import test from "node:test";
import assert from "node:assert/strict";
import robots from "../../src/app/robots";
import { SAMPLE_BREAKING_NEWS } from "../../src/data/mock-news";
import { validateAdminBootstrapInput } from "../../src/db/bootstrap-helpers";
import { AuthConfigurationError } from "../../src/lib/auth/repository";
import {
  getEditionByDate,
  getPublishedEditions,
} from "../../src/lib/epaper-service";
import {
  getAllArticles,
  getArticleBySlug,
  getArticlesByCategory,
  getHomepageData,
  searchArticles,
} from "../../src/lib/news-service";
import { resolveCmsBackendForPublicRead } from "../../src/lib/repositories/cms-resolver";

test("Public newspaper and E-Paper services remain intact and populated without MySQL", () => {
  const home = getHomepageData();
  assert.ok(home.leadArticle.title.length > 0);
  assert.ok(home.topStories.length >= 1);
  assert.ok(SAMPLE_BREAKING_NEWS.length >= 1);

  const all = getAllArticles();
  assert.ok(all.length >= 10);

  const desh = getArticlesByCategory("desh");
  assert.ok(desh.length >= 1);

  const detail = getArticleBySlug(home.leadArticle.slug);
  assert.ok(detail);
  assert.ok(detail.content.length >= 1);

  const searchHits = searchArticles("भारत");
  assert.ok(searchHits.length >= 1);

  const editions = getPublishedEditions();
  assert.ok(editions.length >= 1);
  const latestEdition = getEditionByDate(editions[0].publicationDate);
  assert.ok(latestEdition);
  assert.ok(latestEdition.pages.length >= 1);
});

test("resolveCmsBackendForPublicRead enforces strict separation between dev mock and fail-closed production mode", () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const origNodeEnv = mutableEnv.NODE_ENV;
  const origMode = mutableEnv.DATA_SOURCE_MODE;

  try {
    // Production mode without DATA_SOURCE_MODE=mysql MUST fail closed (never silently fall back to mock)
    mutableEnv.NODE_ENV = "production";
    mutableEnv.DATA_SOURCE_MODE = "mock";
    assert.throws(() => resolveCmsBackendForPublicRead(), AuthConfigurationError);

    // Non-production dev mode with DATA_SOURCE_MODE=mock resolves isolated mock cleanly
    mutableEnv.NODE_ENV = "development";
    mutableEnv.DATA_SOURCE_MODE = "mock";
    const devBackend = resolveCmsBackendForPublicRead();
    assert.ok(devBackend);
  } finally {
    mutableEnv.NODE_ENV = origNodeEnv;
    mutableEnv.DATA_SOURCE_MODE = origMode;
  }
});

test("Administrator bootstrap validator enforces explicit authorization and strong passwords without defaults", () => {
  const missingConfirm = validateAdminBootstrapInput({
    confirmFlag: "",
    name: "Chief Admin",
    email: "admin@anmolsandesh.org",
    password: "StrongPassword!2026",
  });
  assert.equal(missingConfirm.ok, false);

  const weakPass = validateAdminBootstrapInput({
    confirmFlag: "CREATE_INITIAL_SUPER_ADMIN",
    name: "Chief Admin",
    email: "admin@anmolsandesh.org",
    password: "password1234",
  });
  assert.equal(weakPass.ok, false);

  const valid = validateAdminBootstrapInput({
    confirmFlag: "CREATE_INITIAL_SUPER_ADMIN",
    name: "Chief Admin",
    email: "Admin@AnmolSandesh.org",
    password: "StrongPassword!2026#",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedEmail, "admin@anmolsandesh.org");

  // Google-only bootstrap mode enforces ADMIN_ALLOWED_EMAIL without requiring a password
  const googleMismatch = validateAdminBootstrapInput({
    confirmFlag: "CREATE_INITIAL_SUPER_ADMIN",
    authMode: "google",
    allowedEmail: "digital.anmolsandesh@gmail.com",
    name: "Primary Admin",
    email: "someone@gmail.com",
  });
  assert.equal(googleMismatch.ok, false);

  const googleOk = validateAdminBootstrapInput({
    confirmFlag: "CREATE_INITIAL_SUPER_ADMIN",
    authMode: "google",
    allowedEmail: "digital.anmolsandesh@gmail.com",
    name: "Primary Admin",
    email: "Digital.AnmolSandesh@gmail.com",
  });
  assert.equal(googleOk.ok, true);
  assert.equal(googleOk.authMode, "google");
  assert.equal(googleOk.normalizedEmail, "digital.anmolsandesh@gmail.com");
});

test("robots.txt switches to Disallow: / on staging noindex and preserves /admin /api disallow in production", async () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const origAppEnv = mutableEnv.APP_ENV;
  const origNoindex = mutableEnv.SITE_NOINDEX;
  const origOrigin = mutableEnv.APP_ORIGIN;

  try {
    mutableEnv.APP_ENV = "staging";
    mutableEnv.SITE_NOINDEX = "true";
    mutableEnv.APP_ORIGIN = "https://staging.anmolsandesh.org";
    const stagingRobots = await robots();
    assert.deepEqual(stagingRobots.rules, [{ userAgent: "*", disallow: "/" }]);
    assert.equal(stagingRobots.host, "https://staging.anmolsandesh.org");

    mutableEnv.APP_ENV = "production";
    mutableEnv.SITE_NOINDEX = "false";
    mutableEnv.APP_ORIGIN = "https://anmolsandesh.org";
    const prodRobots = await robots();
    assert.deepEqual(prodRobots.rules, [
      { userAgent: "*", allow: "/", disallow: ["/admin/", "/api/", "/reporter/", "/profile"] },
    ]);
  } finally {
    mutableEnv.APP_ENV = origAppEnv;
    mutableEnv.SITE_NOINDEX = origNoindex;
    mutableEnv.APP_ORIGIN = origOrigin;
  }
});
