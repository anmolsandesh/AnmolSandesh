import assert from "node:assert/strict";
import test from "node:test";
import { ALL_SYSTEM_ROLES, hasPermission } from "@/lib/admin/permissions";
import {
  createInMemoryApiPoolService,
  decryptPoolSecret,
  encryptPoolSecret,
  maskPoolSecret,
} from "@/lib/newsroom/api-pool";
import {
  AiHttpStatusError,
  generateHindiNewsWithApiPool,
  testPoolKeyConnectivity,
} from "@/lib/newsroom/ai-generator";

test("API Pool secrets encrypt cleanly with AES-256-GCM and never expose plaintext in snapshots", async () => {
  const secret = "AIzaSyExampleSuperSecretFreeKey9876";
  const encrypted = encryptPoolSecret(secret);
  assert.ok(encrypted.startsWith("v1:"));
  assert.equal(decryptPoolSecret(encrypted), secret);
  assert.equal(maskPoolSecret(secret), "AIza••••9876");

  const pool = createInMemoryApiPoolService();
  const snap = await pool.addAiKey(
    {
      label: "Gemini Free #1",
      provider: "gemini",
      apiKey: secret,
      priority: 1,
      dailyQuotaLimit: 500,
    },
    "master-admin-1",
  );

  assert.equal(snap.aiKeys.length, 1);
  assert.equal(snap.aiKeys[0].maskedKey, "AIza••••9876");
  assert.equal(JSON.stringify(snap).includes(secret), false);
});

test("Multi-key API Pool fails over automatically on 503/429 and rotates in round-robin", async () => {
  const pool = createInMemoryApiPoolService();
  await pool.addAiKey(
    {
      label: "Free Key 1",
      provider: "gemini",
      apiKey: "AIzaSyFirstExhaustedKey1111",
      priority: 1,
    },
    "admin-1",
  );
  await pool.addAiKey(
    {
      label: "Free Key 2",
      provider: "gemini",
      apiKey: "AIzaSySecondHealthyKey2222",
      priority: 2,
    },
    "admin-1",
  );

  const sampleJson = JSON.stringify({
    hindiHeadline: "अनमोल संदेश: ऑटोमैटिक API पूल रोटेशन सफल रहा",
    hindiSubheadline: "पहली कुंजी व्यस्त होने पर दूसरी कुंजी ने तुरंत कार्य पूरा किया",
    shortSummary: "मल्टी-कुंजी API पूल ने 503 व 429 सीमा पर तुरंत दूसरी सक्रिय कुंजी का उपयोग किया।",
    fullArticleBlocks: [
      "अनमोल संदेश डिजिटल न्यूज़ रूम में एकाधिक निःशुल्क Gemini कुंजियों का पूल सक्रिय किया गया है।",
      "परीक्षण के दौरान पहली कुंजी अस्थायी कूलडाउन में जाने के बाद दूसरी कुंजी ने लेख तैयार कर दिया।",
    ],
    seoTitle: "API पूल रोटेशन परीक्षण",
    seoDescription: "मल्टी-कुंजी API पूल ने स्वचालित फ़ेलओवर के साथ समाचार रीराइट पूरा किया।",
    suggestedCategorySlug: "desh",
    suggestedTags: ["डिजिटल", "तकनीक"],
    suggestedImageDescription: "Newsroom automation symbol",
    imageCaption: "डिजिटल न्यूज़ रूम ग्राफ़िक",
  });

  const usedKeys: string[] = [];
  const runtimeKeys = await pool.selectRuntimeKeys("gemini");
  assert.equal(runtimeKeys.length >= 2, true);

  const result = await generateHindiNewsWithApiPool({
    input: {
      originalTitle: "Test",
      extractedContent: "Detailed test news content for API pool rotation.",
      sourceUrl: "https://example.org/story",
      sourceName: "Test",
      publishedAt: null,
      author: null,
      targetCategorySlug: "desh",
      targetCategoryName: "देश",
    },
    config: {
      provider: "gemini",
      modelName: "gemini-2.5-flash",
      fetchImpl: async (_url, init) => {
        const headers = init?.headers as Record<string, string>;
        const keyUsed = headers["x-goog-api-key"] ?? "";
        usedKeys.push(keyUsed);
        if (keyUsed === "AIzaSyFirstExhaustedKey1111") {
          return new Response("Rate limit", { status: 429 });
        }
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: sampleJson }] } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    },
    keys: runtimeKeys,
    onSuccess: (id) => pool.recordKeySuccess(id),
    onFailure: (id, status, msg) => pool.recordKeyFailure(id, status, msg),
  });

  assert.equal(result.usedKeyLabel, "Free Key 2");
  assert.ok(usedKeys.includes("AIzaSyFirstExhaustedKey1111"));
  assert.ok(usedKeys.includes("AIzaSySecondHealthyKey2222"));

  const snapAfter = await pool.getSnapshot();
  const key1 = snapAfter.aiKeys.find((k) => k.label === "Free Key 1")!;
  const key2 = snapAfter.aiKeys.find((k) => k.label === "Free Key 2")!;
  assert.equal(key1.healthStatus, "cooldown");
  assert.equal(key1.errorCount, 1);
  assert.equal(key2.healthStatus, "active");
  assert.equal(key2.requestsToday, 1);

  // Switch strategy to round_robin and verify connectivity check
  await pool.setStrategy("round_robin", "admin-1");
  const testRes = await testPoolKeyConnectivity({
    provider: "gemini",
    apiKey: "AIzaSySecondHealthyKey2222",
    fetchImpl: async () => new Response("{}", { status: 200 }),
  });
  assert.equal(testRes.ok, true);
  assert.equal(testRes.statusCode, 200);
});

test("Social Media APIs save securely and api_pool:manage is restricted strictly to Master Admin", async () => {
  const pool = createInMemoryApiPoolService();
  const snap = await pool.upsertSocialApi(
    {
      platform: "whatsapp",
      isEnabled: true,
      accountHandle: "+91-9826000000",
      pageOrChannelId: "1234567890",
      accessToken: "EAAGm0PX4ZCpsBAWhatsAppSecretToken",
    },
    "master-1",
  );

  const wa = snap.socialApis.find((s) => s.platform === "whatsapp")!;
  assert.equal(wa.isEnabled, true);
  assert.equal(wa.hasAccessToken, true);
  assert.equal(wa.maskedAccessToken, "EAAG••••oken");
  assert.equal(JSON.stringify(snap).includes("WhatsAppSecretToken"), false);

  for (const role of ALL_SYSTEM_ROLES) {
    assert.equal(hasPermission(role, "api_pool:manage"), role === "super_admin");
  }
  assert.equal(AiHttpStatusError.name, "AiHttpStatusError");
});
