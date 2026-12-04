import assert from "node:assert/strict";
import test from "node:test";
import {
  buildChatGptCopyPrompt,
  parseStructuredArticlePaste,
} from "@/lib/newsroom/smart-paste-parser";

test("Smart Paste parser extracts labeled Hindi & English ChatGPT outputs cleanly", () => {
  const raw = [
    "**शीर्षक:** इंदौर मेट्रो कॉरिडोर के दूसरे चरण का ट्रायल सफल",
    "**उपशीर्षक:** आगामी माह से यात्रियों के लिए नियमित संचालन शुरू होने की संभावना",
    "**सारांश:** इंदौर में शहरी परिवहन को गति देते हुए मेट्रो के अगले खंड का तकनीकी परीक्षण सफलतापूर्वक पूरा किया गया।",
    "**लेख:**",
    "मध्य प्रदेश की आर्थिक राजधानी इंदौर में शहरी आवागमन को सुगम बनाने की दिशा में बड़ा कदम उठाया गया है।",
    "",
    "तकनीकी टीम ने सिग्नलिंग, ब्रेकिंग और यात्री सुरक्षा मानकों की गहन जांच पूरी कर ली है।",
    "",
    "अधिकारियों के अनुसार परिचालन शुरू होने से प्रमुख चौराहों का ट्रैफ़िक दबाव कम होगा।",
    "**टैग्स:** इंदौर, मेट्रो रेल, मध्य प्रदेश, शहरी विकास",
    "**स्थान:** इंदौर, मध्य प्रदेश",
  ].join("\n");

  const parsed = parseStructuredArticlePaste(raw);
  assert.equal(parsed.matchedMode, "labeled");
  assert.equal(parsed.title, "इंदौर मेट्रो कॉरिडोर के दूसरे चरण का ट्रायल सफल");
  assert.equal(parsed.subheadline, "आगामी माह से यात्रियों के लिए नियमित संचालन शुरू होने की संभावना");
  assert.match(parsed.summary, /इंदौर में शहरी परिवहन/);
  assert.equal(parsed.bodyParagraphs.length, 3);
  assert.deepEqual(parsed.tags, ["इंदौर", "मेट्रो रेल", "मध्य प्रदेश", "शहरी विकास"]);
  assert.equal(parsed.location, "इंदौर, मध्य प्रदेश");
});

test("Smart Paste parser handles unlabeled multi-line pastes cleanly", () => {
  const raw = [
    "# भोपाल में जल संरक्षण महाभियान की शुरुआत",
    "तालाबों और बावड़ियों के पुनरुद्धार हेतु विशेष कार्ययोजना लागू",
    "नगर प्रशासन और नागरिकों की सहभागिता से शहर के पारंपरिक जल स्रोतों की सफाई और संरक्षण शुरू किया गया है।",
    "पहले सप्ताह में बारह प्रमुख जल संरचनाओं से गाद निकालने का कार्य प्रारंभ हुआ।",
    "स्थानीय स्वयंसेवी संगठनों ने भी इस अभियान में सक्रिय सहयोग दिया है।",
  ].join("\n\n");

  const parsed = parseStructuredArticlePaste(raw);
  assert.equal(parsed.matchedMode, "positional");
  assert.equal(parsed.title, "भोपाल में जल संरक्षण महाभियान की शुरुआत");
  assert.equal(parsed.subheadline, "तालाबों और बावड़ियों के पुनरुद्धार हेतु विशेष कार्ययोजना लागू");
  assert.match(parsed.summary, /नगर प्रशासन और नागरिकों/);
  assert.equal(parsed.bodyParagraphs.length, 2);

  const prompt = buildChatGptCopyPrompt({
    title: "मूल खबर",
    summary: "सारांश",
    bodyText: "विवरण",
    supportingNotes: "",
    categoryName: "मध्य प्रदेश",
  });
  assert.match(prompt, /अनमोल संदेश/);
  assert.match(prompt, /शीर्षक:/);
});
