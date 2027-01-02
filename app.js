import { mountMvpQuickSave } from './mvp-quick-save.mjs?v=owner-preview-3';
import { getClient } from './studio-client.mjs?v=release-20261113';
import { mountPhoneAuth } from './sms-auth.mjs?v=studio-promo-3';
import { toolAccess, balanceLabel } from './studio-access.mjs?v=release-20261113';
import { mountInstallPrompt } from './install-prompt.mjs?v=studio-promo-1';

const config = window.DRESSUP_CONFIG || {};
const configured = Boolean(config.supabaseUrl && config.supabasePublishableKey);
const supabase = configured ? await getClient() : null;
const PENDING_AUTH_ACTION_KEY = "dressupSeshPendingAuthAction";
const PENDING_CONFIRMATION_EMAIL_KEY = "dressupSeshPendingConfirmationEmail";
const PROMO_SEEN_KEY = "dressupSeshPromoSeen";
const entryParams = new URLSearchParams(window.location.search);
const promoEntry = entryParams.get("promo") === "1";
const incomingPromoSource = (entryParams.get("source") || entryParams.get("ref") || "").toLowerCase();
const promoSignupData = promoEntry && /^promo-[a-z0-9][a-z0-9_-]{0,74}$/.test(incomingPromoSource)
  ? { studio_promo_source: incomingPromoSource }
  : undefined;
const studioTabs = ["photos", "listing", "creative", "upgrade"];
let studioSessionOpened = false;
let authMode = "";
let signupInFlight = false;
let betaSurveyRouting = false;
let upgradeController = null;
let mvpQuickSave = null;
const activeGenerationJobs = new Set();
const appliedGenerationJobs = new Set();
const uncertainGenerationOperations = new Set();
let recoveringGenerationJobs = false;
let recoveredForUser = "";

function readSessionValue(key) {
  try {
    return window.sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeSessionValue(key, value) {
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    // The flow still works when browser storage is unavailable.
  }
}

const requestedAuthIntent = entryParams.get("intent");
const state = {
  photos: [],
  clientItemId: crypto.randomUUID(),
  access: null,
  background: "white",
  processing: false,
  processedCount: 0,
  processingTotal: 0,
  session: null,
  creativeType: "on_body",
  creativeReference: null,
  creativeReferenceUrl: "",
  creativeResults: [],
  creativeGenerating: false,
  listingGenerating: false,
  editorPhotoId: null,
  editorImage: null,
  editorOriginalCanvas: null,
  editorMode: "remove",
  editorStrokes: [],
  editorDrawing: false,
  editorCurrentStroke: null,
  editorZoom: 1,
  editorBaseDisplayWidth: 0,
  editorPanStart: null,
  pendingConfirmationEmail: readSessionValue(PENDING_CONFIRMATION_EMAIL_KEY),
  pendingAuthAction: requestedAuthIntent === "subscribe" ? "subscribe"
    : requestedAuthIntent === "signup" ? "" : readSessionValue(PENDING_AUTH_ACTION_KEY),
  checkoutContinuing: false
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const elements = {
  input: $("#file-input"), dropzone: $("#dropzone"), grid: $("#photo-grid"),
  count: $("#photo-count"), actionBar: $("#action-bar"), process: $("#process-button"), clearAll: $("#clear-all"),
  studioIntro: $("#studio-intro"), goalTracker: $("#goal-tracker"), goalTrackerCopy: $("#goal-tracker-copy"),
  photosTabStatus: $("#photos-tab-status"), listingTabStatus: $("#listing-tab-status"), creativeTabStatus: $("#creative-tab-status"),
  saveAllAssets: $("#save-all-assets"), saveAllMobile: $("#save-all-mobile"), copyButton: $("#copy-all-global"),
  listingPanel: $("#listing-panel"), photosPanel: $("#photos-panel"), creativePanel: $("#creative-panel"),
  emptyListing: $("#empty-listing"), listingLayout: $("#listing-layout"), sourceStrip: $("#source-strip"),
  listingButton: $("#listing-button"), listingNote: $("#listing-note"), listingAdditional: $("#listing-additional-info"), listingOutput: $("#listing-output"),
  outputPlaceholder: $("#output-placeholder"), listingError: $("#listing-error"),
  authButton: $("#auth-button"), authDialog: $("#auth-dialog"), authForm: $("#auth-form"),
  authTitle: $("#auth-title"), authDescription: $("#auth-description"), signupButton: $("#signup-button"),
  authEmail: $("#auth-email"), authPassword: $("#auth-password"), authMessage: $("#auth-message"),
  loginGate: $("#login-gate"), gateSignIn: $("#gate-signin"), gateCreate: $("#gate-create"), gateMessage: $("#gate-message"),
  magicLinkButton: $("#magic-link-button"), forgotPasswordButton: $("#forgot-password-button"), resendButton: $("#resend-button"),
  usagePill: $("#usage-pill"), planButton: $("#plan-button"), paywallDialog: $("#paywall-dialog"),
  paywallSubscribe: $("#paywall-subscribe"),
  billingDialog: $("#billing-dialog"), billingClose: $("#billing-close"), billingPlanTitle: $("#billing-plan-title"),
  billingSummary: $("#billing-summary"), billingItemsRow: $("#billing-items-row"), billingItems: $("#billing-items"),
  billingCreditRows: $("#billing-credit-rows"), billingBackground: $("#billing-background"),
  billingCopy: $("#billing-copy"), billingCreative: $("#billing-creative"), billingBonusNote: $("#billing-bonus-note"),
  billingSubscribe: $("#billing-subscribe"), billingAddCredits: $("#billing-add-credits"), billingManage: $("#billing-manage"),
  billingMessage: $("#billing-message"), billingProWaitlist: $("#billing-pro-waitlist"), proWaitlistForm: $("#pro-waitlist-form"),
  proWaitlistEmail: $("#pro-waitlist-email"), proWaitlistMessage: $("#pro-waitlist-message"),
  emptyCreative: $("#empty-creative"), creativeLayout: $("#creative-layout"), creativeSourceStrip: $("#creative-source-strip"),
  creativeReference: $("#creative-reference"), referencePicker: $("#reference-picker"), referencePreview: $("#reference-preview"),
  referenceImage: $("#reference-image"), removeReference: $("#remove-reference"), creativeInstructions: $("#creative-instructions"),
  creativeGenerate: $("#creative-generate"), creativeOutput: $(".creative-output"), creativePlaceholder: $("#creative-placeholder"),
  creativeResults: $("#creative-results"), creativeCount: $("#creative-count"), creativeSaveAll: $("#creative-save-all"), creativeError: $("#creative-error"),
  editorDialog: $("#photo-editor-dialog"), editorStage: $("#photo-editor-stage"), editorCanvas: $("#photo-editor-canvas"), editorBrush: $("#editor-brush-size"),
  editorBrushOutput: $("#editor-brush-output"), editorUndo: $("#editor-undo"), editorReset: $("#editor-reset"),
  editorRemove: $("#editor-mode-remove"), editorRestore: $("#editor-mode-restore"), editorMove: $("#editor-mode-move"),
  editorZoom: $("#editor-zoom"), editorZoomOutput: $("#editor-zoom-output"), editorZoomOut: $("#editor-zoom-out"), editorZoomIn: $("#editor-zoom-in"),
  editorCancel: $("#editor-cancel"), editorApply: $("#editor-apply")
};
const authCaptcha = window.DRESSUP_TURNSTILE?.create('auth-turnstile', {
  action: 'studio_auth',
  onError: message => { elements.authMessage.textContent = message; }
}) || { enabled: false, getToken: () => undefined, reset: () => {} };

function getCaptchaToken(captcha, messageElement) {
  const token = captcha.getToken();
  if (captcha.enabled && !token) {
    messageElement.textContent = 'Complete the security check, then try again.';
    return null;
  }
  return token;
}

function setPendingAuthAction(action = "") {
  state.pendingAuthAction = action === "subscribe" ? "subscribe" : "";
  writeSessionValue(PENDING_AUTH_ACTION_KEY, state.pendingAuthAction);
}

function updateAuthDialogCopy() {
  const subscribing = state.pendingAuthAction === "subscribe";
  const signingUp = authMode === "signup";
  elements.authTitle.textContent = subscribing ? "Create your account to subscribe"
    : signingUp ? "Create your free account" : "Sign in to your studio";
  elements.authDescription.textContent = subscribing
    ? "Create an account or sign in. After email confirmation, we’ll take you directly to secure checkout."
    : signingUp ? $("#studio-promo-lead").textContent
      : "Use an existing account or create one to process your first three items free.";
  elements.signupButton.textContent = subscribing ? "CREATE ACCOUNT & CONTINUE" : "CREATE FREE ACCOUNT";
  elements.signupButton.hidden = signingUp;
  $("#auth-submit").textContent = signingUp ? "CREATE FREE ACCOUNT" : "SIGN IN";
  $("#auth-signin-instead").hidden = !signingUp;
  elements.authPassword.autocomplete = signingUp ? "new-password" : "current-password";
  elements.magicLinkButton.hidden = signingUp;
  elements.forgotPasswordButton.hidden = signingUp;
  const newPhoneAccount = $("#phone-login [data-new]");
  if (newPhoneAccount) newPhoneAccount.checked = signingUp;
}

function showPromoState() {
  const exploring = promoEntry && !state.session && !studioSessionOpened;
  document.body.classList.toggle("studio-promo-entry", promoEntry);
  document.body.classList.toggle("studio-promo-guest", exploring);
  $("#studio-promo-tools").hidden = !promoEntry || (!exploring && !state.session);
  $("#studio-promo-signup").hidden = !exploring;
  $("#studio-promo-samples").hidden = !exploring || $(".mode-tabs .active")?.dataset.tab === "upgrade";
  if (!exploring && $("#studio-promo-dialog").open) $("#studio-promo-dialog").close();
}

function captchaFailureMessage(error) {
  const message = String(error?.message || "");
  return /captcha|invalid-input-response/i.test(message)
    ? "The security check expired. Complete the new check, then try again."
    : message;
}

const creativeLabels = {
  on_body: "GENERATE ON-THE-BODY PHOTO",
  ghost: "GENERATE GHOST MANNEQUIN",
  influencer: "GENERATE INFLUENCER POST",
  editorial: "GENERATE EDITORIAL IMAGE"
};

if (configured) {
  $("#connection-pill").classList.add("online");
  $("#connection-copy").textContent = "Listing connection ready";
}

function copyBalanceLabel(access) {
  return !access.access_suspended && (access.owner || (access.paid && access.copy_remaining === null))
    ? "Unlimited" : Math.max(0, Number(access.copy_remaining || 0));
}

function applyAccess(access) {
  if (!access) return;
  state.access = access;
  void upgradeController?.setSession(state.session);
  const suspended = Boolean(access.access_suspended);
  const refundNotice = $("#membership-refund-notice");
  refundNotice?.classList.toggle("hidden", !suspended);
  const refundManage = $("#refund-manage-billing");
  refundManage?.classList.toggle("hidden", !suspended || !["active", "trialing"].includes(access.subscription_status));
  const subscribed = Boolean(access.owner || access.paid);
  document.body.classList.toggle("subscribed-studio", subscribed);
  elements.goalTracker.classList.toggle("hidden", !subscribed);
  elements.usagePill.classList.remove("hidden");
  if (suspended) {
    elements.usagePill.textContent = "SUBSCRIBE TO CONTINUE";
    elements.usagePill.setAttribute("aria-label", "Membership refunded. Subscribe to continue using Studio.");
  } else if (access.owner) {
    elements.usagePill.textContent = "UNLIMITED ACCESS";
  } else if (access.paid) {
    const background = balanceLabel(access.background_remaining);
    const copy = copyBalanceLabel(access);
    const creative = balanceLabel(access.creative_remaining);
    elements.usagePill.textContent = `BG ${background} · COPY ${copy} · CREATIVE ${creative}`;
    elements.usagePill.setAttribute("aria-label", `${background} photo cleanup, ${copy === "Unlimited" ? "unlimited listing copy" : `${copy} listing copy credits`}, and ${creative} creative image credits available`);
  } else {
    const remaining = Math.max(0, Number(access.items_remaining || 0));
    elements.usagePill.textContent = `${remaining} FREE ITEM${remaining === 1 ? "" : "S"} LEFT`;
  }
  renderBilling(access);
  render();
}

function setTabStatus(element, status, label) {
  if (!element) return;
  element.dataset.status = status || "";
  element.parentElement?.setAttribute("aria-label", label);
}

function updateWorkflowSignals() {
  const hasPhotos = state.photos.length > 0;
  const productPhotos = state.photos.filter((photo) => photo.preview && !photo.referenceOnly && !photo.error);
  const photosReady = productPhotos.length > 0 && productPhotos.every((photo) => Boolean(photo.resultBlob));
  const listingReady = Boolean(elements.listingOutput.textContent.trim());
  const creativeReady = state.creativeResults.length > 0;

  setTabStatus(
    elements.photosTabStatus,
    state.processing ? "processing" : photosReady ? "ready" : "",
    `Photo Cleanup${state.processing ? ": processing" : photosReady ? ": assets ready" : ": nothing ready yet"}`
  );
  setTabStatus(
    elements.listingTabStatus,
    state.listingGenerating ? "processing" : listingReady ? "ready" : "",
    `Listing Copy${state.listingGenerating ? ": processing" : listingReady ? ": assets ready" : ": nothing ready yet"}`
  );
  setTabStatus(
    elements.creativeTabStatus,
    state.creativeGenerating ? "processing" : creativeReady ? "ready" : "",
    `Creative Images${state.creativeGenerating ? ": processing" : creativeReady ? ": assets ready" : ": nothing ready yet"}`
  );

  let goal = "Add product photos";
  if (state.processing) goal = "Clean the uploaded photos";
  else if (hasPhotos && !photosReady) goal = "Remove the photo backgrounds";
  else if (photosReady && !listingReady) goal = "Create the listing copy";
  else if (state.listingGenerating) goal = "Finish the listing copy";
  else if (listingReady && !creativeReady) goal = "Create a campaign image or save the item";
  else if (state.creativeGenerating) goal = "Finish the campaign image";
  else if (photosReady && listingReady) goal = "Save all assets and start the next item";
  elements.goalTrackerCopy.textContent = goal;

  const hasSavableAssets = hasPhotos || listingReady || creativeReady;
  elements.saveAllAssets.disabled = !hasSavableAssets || state.processing || state.creativeGenerating || state.listingGenerating;
  if (!window.DRESSUP_HANDLES_PHONE_SAVE) elements.saveAllMobile.disabled = savableRecordPhotos().length === 0 || state.processing;
  elements.copyButton.disabled = !listingReady;
}

function renderBilling(access = state.access) {
  if (!access) return;
  const suspended = Boolean(access.access_suspended);
  const paid = Boolean(access.paid);
  const owner = Boolean(access.owner);
  const itemsRemaining = owner ? "∞" : Math.max(0, Number(access.items_remaining || 0));
  const backgroundRemaining = owner ? "∞" : balanceLabel(access.background_remaining);
  const copyRemaining = owner ? "∞" : copyBalanceLabel(access);
  const creativeRemaining = owner ? "∞" : balanceLabel(access.creative_remaining);
  const bonusBackground = Math.max(0, Number(access.bonus_background_credits || 0));
  const bonusCopy = copyRemaining === "Unlimited" ? 0 : Math.max(0, Number(access.bonus_copy_credits || 0));
  const bonusCreative = Math.max(0, Number(access.bonus_creative_credits || 0));
  const bonusTotal = bonusBackground + bonusCopy + bonusCreative;

  elements.billingItems.textContent = String(itemsRemaining);
  elements.billingBackground.textContent = String(backgroundRemaining);
  elements.billingCopy.textContent = String(copyRemaining);
  elements.billingCreative.textContent = String(creativeRemaining);
  elements.billingItemsRow.classList.toggle("hidden", owner || paid || suspended);
  elements.billingCreditRows.classList.toggle("hidden", !owner && !paid && !suspended);
  elements.billingBonusNote.classList.toggle("hidden", !paid || bonusTotal === 0);
  elements.billingBonusNote.textContent = bonusTotal > 0
    ? `Includes saved trial credits: ${bonusBackground} photo cleanup${copyRemaining === "Unlimited" ? "" : `, ${bonusCopy} copy`} and ${bonusCreative} creative.`
    : "";

  elements.billingPlanTitle.textContent = owner ? "Studio Owner" : suspended ? "Membership refunded" : paid ? "Private Beta" : "Free Studio Trial";
  elements.billingSummary.textContent = owner
    ? "Unlimited Studio access is active."
    : suspended
      ? "Your refunded membership no longer provides workflow access. Subscribe to continue. If your old subscription is still active, cancel it in Manage billing first to stop renewal."
    : paid
      ? access.cancel_at_period_end
        ? `Your plan remains active through ${formatBillingDate(access.current_period_end)}.`
        : copyRemaining === "Unlimited" ? "Your membership includes unlimited listing copy every month, plus your photo cleanup and creative image allowances." : "Your monthly credits are designed for 20 items+; your mix depends on how you use them."
      : "Three free listings share 15 photo cleanups, 3 copy generations and 3 creative images.";
  elements.billingSubscribe.classList.toggle("hidden", owner || paid);
  elements.billingAddCredits.classList.toggle("hidden", owner || !paid);
  elements.billingManage.classList.toggle("hidden", owner || (!paid && !(suspended && ["active", "trialing"].includes(access.subscription_status))));
}

function formatBillingDate(value) {
  if (!value) return "the end of your billing period";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "the end of your billing period" : date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

function showPaywall() {
  if (!elements.paywallDialog.open) elements.paywallDialog.showModal();
}

function handleApiProblem(problem = {}) {
  if (problem.access) applyAccess(problem.access);
  if (problem.code === "TRIAL_EXHAUSTED") showPaywall();
  if (problem.code === "SUBSCRIPTION_REFUNDED") openBilling("Your membership was refunded. Subscribe to continue using Studio.");
  if (problem.code === "OPERATION_LIMIT" && problem.access?.operation === "creative_image" && state.access?.paid) {
    openBilling("You’ve used the creative images included this month. Add 10 more whenever you need them.");
  }
}

function generationHeaders() {
  if (!state.session) throw new Error("Sign in again to recover your result.");
  return {
    apikey: config.supabasePublishableKey,
    Authorization: `Bearer ${state.session.access_token}`
  };
}

function activeItemKey(userId) {
  return `dressupSeshActiveItem:${userId}`;
}

function keepActiveItem() {
  if (state.session?.user?.id) {
    try { localStorage.setItem(activeItemKey(state.session.user.id), state.clientItemId); } catch { /* optional */ }
  }
}

function generationEndpoint(query = "") {
  return `${config.supabaseUrl}/functions/v1/studio-generation-jobs${query}`;
}

function generationOperationKey(operation, clientPhotoId = "") {
  return operation === "background_remove" ? `${operation}:${clientPhotoId}` : operation;
}

function blockUncertainGeneration(operation, clientPhotoId = "") {
  uncertainGenerationOperations.add(generationOperationKey(operation, clientPhotoId));
  if (operation === "background_remove") {
    const photo = state.photos.find((item) => item.analyticsId === clientPhotoId);
    if (photo) photo.retryBlocked = true;
  }
  render();
}

function clearUncertainGeneration(operation, clientPhotoId = "") {
  uncertainGenerationOperations.delete(generationOperationKey(operation, clientPhotoId));
  if (operation === "background_remove") {
    const photo = state.photos.find((item) => item.analyticsId === clientPhotoId);
    if (photo) photo.retryBlocked = false;
  }
}

async function waitUntilVisible() {
  if (!document.hidden) return;
  await new Promise((resolve) => {
    const onVisible = () => {
      if (!document.hidden) {
        document.removeEventListener("visibilitychange", onVisible);
        resolve();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  });
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) state.session = data.session;
  } catch {
    // Status checks will retry after connectivity returns.
  }
}

const generationPause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getGenerationJob(id) {
  const response = await fetch(generationEndpoint(`?id=${encodeURIComponent(id)}`), {
    headers: generationHeaders(), cache: "no-store"
  });
  if (!response.ok) {
    if (response.status === 404) return null;
    const error = new Error("Could not check the generation. Your result may still be processing.");
    error.code = "STATUS_UNKNOWN";
    throw error;
  }
  return (await response.json()).job;
}

async function waitForGeneration(id, allowMissing = false) {
  let missing = 0;
  let networkFailures = 0;
  for (;;) {
    await waitUntilVisible();
    let job;
    try {
      job = await getGenerationJob(id);
      networkFailures = 0;
    } catch (error) {
      if (++networkFailures > 6) {
        error.code = "STATUS_UNKNOWN";
        throw error;
      }
      await generationPause(2000);
      continue;
    }
    if (!job) {
      if (allowMissing && ++missing < 4) {
        await generationPause(1200);
        continue;
      }
      const error = new Error("We couldn't confirm this upload. Reopen Studio to check its status before trying again.");
      error.code = "STATUS_UNKNOWN";
      throw error;
    }
    if (job.status === "succeeded") return job;
    if (job.status === "failed") {
      const error = new Error(job.error || "Generation failed.");
      error.code = job.error_code;
      throw error;
    }
    if (Date.now() - new Date(job.created_at).getTime() > 8 * 60000) {
      const error = new Error("This generation needs a status check. Please don't retry or spend another credit yet.");
      error.code = "STATUS_UNKNOWN";
      throw error;
    }
    await generationPause(2500);
  }
}

async function generationResult(job) {
  let response;
  try {
    response = await fetch(generationEndpoint(`?id=${encodeURIComponent(job.id)}&result=1`), {
      headers: generationHeaders(), cache: "no-store"
    });
  } catch {
    const error = new Error("Your result is saved. Reopen Studio to recover it before generating again.");
    error.code = "STATUS_UNKNOWN";
    throw error;
  }
  if (!response.ok) {
    const error = new Error("Your result is saved, but the download did not load. Return to Studio to recover it.");
    error.code = "STATUS_UNKNOWN";
    throw error;
  }
  return response;
}

async function runGeneration(form, operation, clientPhotoId = "") {
  const id = crypto.randomUUID();
  form.append("job_id", id);
  form.append("operation", operation);
  keepActiveItem();
  activeGenerationJobs.add(id);
  try {
    let response = null;
    try {
      response = await fetch(generationEndpoint(), {
        method: "POST", headers: generationHeaders(), body: form
      });
    } catch {
      // iOS may discard the response after the upload succeeds. Check the job
      // before deciding whether another request could safely be sent.
      await waitUntilVisible();
    }
    if (response && !response.ok) {
      const problem = await response.json().catch(() => ({}));
      handleApiProblem(problem);
      throw new Error(problem.error || "The generation could not be started.");
    }
    const job = await waitForGeneration(id, true);
    const result = await generationResult(job);
    appliedGenerationJobs.add(id);
    clearUncertainGeneration(operation, clientPhotoId);
    return result;
  } catch (error) {
    if (error.code === "STATUS_UNKNOWN") blockUncertainGeneration(operation, clientPhotoId);
    throw error;
  } finally {
    activeGenerationJobs.delete(id);
  }
}

function showRecoveredProblem(job, message) {
  if (job.error_code === "STATUS_UNKNOWN" || /status check/i.test(message)) {
    blockUncertainGeneration(job.operation, job.client_photo_id || "");
  }
  const target = job.operation === "listing_copy" ? elements.listingError
    : job.operation === "creative_image" ? elements.creativeError : null;
  if (target) {
    target.textContent = message;
    target.classList.remove("hidden");
    return;
  }
  let notice = document.querySelector("#generation-recovery-notice");
  if (!notice) {
    notice = document.createElement("p");
    notice.id = "generation-recovery-notice";
    notice.className = "error-text";
    elements.actionBar.append(notice);
    elements.actionBar.classList.remove("hidden");
  }
  notice.textContent = message;
}

async function restoreGeneration(job) {
  if (appliedGenerationJobs.has(job.id) || activeGenerationJobs.has(job.id)) return;
  const response = await generationResult(job);
  if (job.operation === "background_remove") {
    const cleaned = await response.blob();
    const blob = await applySelectedPhotoBackground(cleaned);
    let photo = state.photos.find((item) => item.analyticsId === job.client_photo_id);
    if (!photo) {
      const file = new File([blob], "recovered-studio-photo.png", { type: blob.type || "image/png" });
      photo = {
        id: crypto.randomUUID(), analyticsId: job.client_photo_id || crypto.randomUUID(),
        originalFile: file, file, normalizedFile: null, preview: URL.createObjectURL(file),
        status: "complete", statusLabel: "recovered", referenceOnly: false, label: "",
        cleanBaseBlob: cleaned, editInstructions: [], resultUrl: "", error: ""
      };
      state.photos.push(photo);
    }
    if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
    photo.cleanBaseBlob = cleaned;
    photo.resultBlob = blob;
    photo.resultUrl = URL.createObjectURL(blob);
    photo.status = "complete";
    photo.statusLabel = "ready";
  } else if (job.operation === "listing_copy") {
    const data = await response.json();
    const listing = cleanListingText(data.listing);
    if (!listing) throw new Error("Your saved listing could not be read.");
    elements.listingOutput.textContent = listing;
    elements.listingOutput.classList.remove("hidden");
    elements.outputPlaceholder.classList.add("hidden");
  } else {
    const data = await response.json();
    if (!data.image) throw new Error("Your saved creative image could not be read.");
    const blob = base64ToBlob(data.image, data.mimeType || "image/jpeg");
    const type = data.format || "on_body";
    const sequence = state.creativeResults.length + 1;
    state.creativeResults.unshift({
      id: job.id, sequence, type,
      label: (creativeLabels[type] || creativeLabels.on_body).replace(/^GENERATE /, "").toLowerCase(),
      blob, url: URL.createObjectURL(blob),
      filename: `dressup-sesh-${type.replaceAll("_", "-")}-${String(sequence).padStart(2, "0")}.jpg`
    });
    renderCreativeResults();
  }
  appliedGenerationJobs.add(job.id);
  clearUncertainGeneration(job.operation, job.client_photo_id || "");
  render();
  void refreshAccess();
}

async function recoverRecentGenerations() {
  if (!state.session || recoveringGenerationJobs) return;
  recoveringGenerationJobs = true;
  try {
    const response = await fetch(generationEndpoint("?recent=1"), {
      headers: generationHeaders(), cache: "no-store"
    });
    if (!response.ok) return;
    const jobs = (await response.json()).jobs || [];
    const userId = state.session.user.id;
    let savedItem = "";
    try { savedItem = localStorage.getItem(activeItemKey(userId)) || ""; } catch { /* optional */ }
    if (!savedItem && jobs.length && !state.photos.length) {
      state.clientItemId = jobs[0].client_item_id;
      keepActiveItem();
    }
    const monthlyId=readCopyDraft();
    const current = jobs.filter((job) => job.client_item_id === state.clientItemId || job.client_item_id === monthlyId).reverse();
    for (const job of current) {
      if (activeGenerationJobs.has(job.id) || appliedGenerationJobs.has(job.id)) continue;
      if (job.status === "failed") {
        if (job.error_code === "STATUS_UNKNOWN") showRecoveredProblem(job, job.error);
        continue;
      }
      if (job.status === "succeeded") {
        await restoreGeneration(job);
      } else {
        void waitForGeneration(job.id).then(restoreGeneration).catch((error) => {
          showRecoveredProblem(job, error.message || "Please check this generation before retrying.");
        });
      }
    }
  } catch (error) {
    console.error("Studio result recovery failed", error);
  } finally {
    recoveringGenerationJobs = false;
  }
}

async function verifyStudioSession(session) {
  if (!configured || !session) return null;
  try {
    const query = new URLSearchParams({ client_item_id: state.clientItemId });
    const response = await fetch(`${config.supabaseUrl}/functions/v1/create-listing?${query}`, {
      method: "GET",
      headers: {
        apikey: config.supabasePublishableKey,
        Authorization: `Bearer ${session.access_token}`
      }
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.access || null;
  } catch {
    return null;
  }
}

async function refreshAccess() {
  if (!state.session) return null;
  const access = await verifyStudioSession(state.session);
  if (access) {
    applyAccess(access);
    void maybeRouteToBetaSurvey();
  }
  return access;
}

async function maybeRouteToBetaSurvey() {
  if (betaSurveyRouting || !state.session || !configured || state.pendingAuthAction === "subscribe" || state.checkoutContinuing) return;
  if (window.location.pathname.includes("/beta/survey")) return;
  betaSurveyRouting = true;
  try {
    const response = await fetch(`${config.supabaseUrl}/functions/v1/get-beta-status`, {
      headers: {
        apikey: config.supabasePublishableKey,
        Authorization: `Bearer ${state.session.access_token}`
      }
    });
    const data = await response.json().catch(() => ({}));
    const beta = data.status;
    if (response.ok && beta?.feedback_prompt_due === true) {
      window.location.assign("/beta/survey/");
    }
  } catch {
    // Survey availability never blocks the Studio workflow.
  } finally {
    betaSurveyRouting = false;
  }
}

async function refreshSession(session) {
  document.body.classList.add("auth-pending");
  if (session?.user?.id && !state.photos.length) {
    try {
      const savedItem = localStorage.getItem(activeItemKey(session.user.id));
      if (savedItem && /^[0-9a-f-]{36}$/i.test(savedItem)) state.clientItemId = savedItem;
    } catch { /* optional */ }
  }
  const access = await verifyStudioSession(session);
  state.session = access ? session : null;
  studioSessionOpened ||= Boolean(state.session);
  state.access = access;
  showPromoState();
  void upgradeController?.setSession(state.session);
  const locked = !state.session;
  document.body.classList.toggle("studio-locked", locked);
  document.body.classList.remove("auth-pending");
  elements.authButton.textContent = state.session ? "SIGN OUT" : "SIGN IN";
  elements.authButton.classList.toggle("signed-in", Boolean(state.session));
  elements.usagePill.classList.toggle("hidden", !state.session);
  elements.planButton.classList.toggle("hidden", !state.session);
  if (!mvpQuickSave) mvpQuickSave = mountMvpQuickSave({
    isOwner: () => Boolean(state.session && state.access?.owner),
    prepareOriginal: createFreshPhotoCopy,
    getCopy: () => elements.listingOutput.textContent,
    getAssets: () => [
      ...originalRecordPhotos().map((r,i)=>({blob:r.shareBlob,name:r.shareFilename,label:`Original ${i+1}`,original:true})),
      ...savableRecordPhotos().filter(r=>!r.photo.referenceOnly).map((r,i)=>({blob:r.shareBlob,name:r.shareFilename,label:`Edited ${i+1}`})),
      ...state.creativeResults.map((r,i)=>({blob:r.blob,name:r.filename,label:`Creative ${i+1}`}))
    ]
  });
  mvpQuickSave.refresh();
  let batchPro=document.getElementById("owner-batch-pro");
  if(access?.owner && !batchPro){
    batchPro=document.createElement("a");
    batchPro.id="owner-batch-pro";
    batchPro.className="plan-button";
    batchPro.textContent="Batch Pro";
    batchPro.href="/owner-pro/";
    elements.planButton.before(batchPro);
  }
  if(batchPro)batchPro.classList.toggle("hidden",!access?.owner);
  if (access) applyAccess(access);
  else {
    document.body.classList.remove("subscribed-studio");
    elements.goalTracker.classList.toggle("hidden", !document.body.classList.contains("studio-promo-guest"));
  }
  elements.gateMessage.textContent = session && !access
    ? "We couldn’t verify this account. Please sign in again."
    : "Try three complete items free, or sign in to continue.";
  if (configured) $("#connection-copy").textContent = state.session ? "Studio ready" : "Sign in required";
  render();
  window.dispatchEvent(new CustomEvent("studio:session", {detail:{session:state.session}}));
  if (state.session) {
    void continuePendingCheckout();
    void maybeRouteToBetaSurvey();
    if (recoveredForUser !== state.session.user.id) {
      recoveredForUser = state.session.user.id;
      void recoverRecentGenerations();
    }
  } else {
    recoveredForUser = "";
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state.session) {
    void refreshAccess();
    if (!activeGenerationJobs.size) void recoverRecentGenerations();
  }
});

async function invokeStudioFunction(name, body = {}) {
  if (!state.session) throw new Error("SIGN_IN_REQUIRED");
  const response = await fetch(`${config.supabaseUrl}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      apikey: config.supabasePublishableKey,
      Authorization: `Bearer ${state.session.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "The request could not be completed.");
    error.code = data.code;
    throw error;
  }
  return data;
}

async function beginCheckout(functionName, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "OPENING CHECKOUT…";
  elements.billingMessage.textContent = "";
  try {
    const data = await invokeStudioFunction(functionName);
    if (!data.url) throw new Error("Checkout did not return a link.");
    window.location.assign(data.url);
  } catch (error) {
    elements.billingMessage.textContent = error.message || "Checkout could not be opened.";
    if (!elements.billingDialog.open) elements.billingDialog.showModal();
    button.disabled = false;
    button.textContent = original;
  }
}

async function continuePendingCheckout() {
  if (!state.session || state.pendingAuthAction !== "subscribe" || state.checkoutContinuing) return;
  state.checkoutContinuing = true;
  setPendingAuthAction("");
  if (elements.authDialog.open) elements.authDialog.close();
  await beginCheckout("create-checkout-session", elements.billingSubscribe);
  state.checkoutContinuing = false;
}

async function joinProWaitlist(email, button, messageElement) {
  if (!configured) {
    messageElement.textContent = "The waitlist is temporarily unavailable.";
    return false;
  }
  if (!email) {
    messageElement.textContent = "Add an email address to join the waitlist.";
    return false;
  }
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "JOINING…";
  messageElement.textContent = "";
  try {
    const response = await fetch(`${config.supabaseUrl}/functions/v1/join-studio-waitlist`, {
      method: "POST",
      headers: { apikey: config.supabasePublishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "We could not add your email.");
    messageElement.textContent = "You’re on the list. We’ll let you know when Pro is ready to try.";
    return true;
  } catch (error) {
    messageElement.textContent = error.message || "Please try again.";
    return false;
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

function openBilling(message = "") {
  renderBilling();
  elements.billingMessage.textContent = message;
  if (!elements.billingDialog.open) elements.billingDialog.showModal();
}

if (supabase) {
  const { data } = await supabase.auth.getSession();
  await refreshSession(data.session);
  supabase.auth.onAuthStateChange((_event, session) => { setTimeout(() => { void refreshSession(session); }, 0); });
} else {
  await refreshSession(null);
}

const billingReturn = new URLSearchParams(window.location.search).get("billing");
if (billingReturn && state.session) {
  if (billingReturn === "cancelled") {
    openBilling("Checkout was cancelled. Nothing was charged.");
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("billing");
    history.replaceState({}, "", cleanUrl);
  } else {
    const successMessage = billingReturn === "credits-success"
      ? "Payment received. Your 10 creative images are being added now."
      : "Subscription received. Your Private Beta access is being activated now.";
    openBilling(successMessage);
    for (const delay of [500, 1200, 2400]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      await refreshAccess();
      if (billingReturn === "credits-success" && Number(state.access?.purchased_creative_credits || 0) > 0) break;
      if (billingReturn === "subscription-success" && state.access?.paid) break;
    }
    elements.billingMessage.textContent = billingReturn === "credits-success"
      ? "Your creative pack is ready."
      : state.access?.paid
        ? "Your Private Beta plan is active."
        : successMessage;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("billing");
    history.replaceState({}, "", cleanUrl);
  }
}

const passwordResetReturn = new URLSearchParams(window.location.search).get("password-reset");
if (passwordResetReturn === "success") {
  elements.authMessage.textContent = "Password updated. Sign in with your new password.";
  if (!elements.authDialog.open) elements.authDialog.showModal();
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("password-reset");
  history.replaceState({}, "", cleanUrl);
}

function photoId(file) {
  return `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`;
}

function resultFileName(photo, index) {
  const originalName = photo.originalFile?.name || photo.file.name || `photo-${index + 1}`;
  const baseName = originalName.replace(/\.[^.]+$/, "").replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "");
  return `clean-${String(index + 1).padStart(2, "0")}-${baseName || "photo"}.png`;
}

function referenceFileName(photo, index, source = photo.originalFile || photo.file) {
  const originalName = source?.name || photo.originalFile?.name || photo.file.name || `photo-${index + 1}`;
  const safeName = originalName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "");
  return `reference-${String(index + 1).padStart(2, "0")}-${safeName || `photo-${index + 1}`}`;
}

function originalFileName(photo, index, source = photo.originalFile || photo.file) {
  const originalName = source?.name || `photo-${index + 1}`;
  const safeName = originalName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "");
  return `original-${String(index + 1).padStart(2, "0")}-${safeName || `photo-${index + 1}`}`;
}

function recordMimeType(blob, filename) {
  if (blob.type) return blob.type;
  const extension = filename.split(".").pop()?.toLowerCase();
  return ({
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    gif: "image/gif", heic: "image/heic", heif: "image/heif"
  })[extension] || "application/octet-stream";
}

function isHeicFile(file) {
  return /\.(heic|heif)$/i.test(file.name) || /^image\/hei(c|f)$/i.test(file.type);
}

async function convertHeicFile(file) {
  if (typeof window.heic2any !== "function") {
    throw new Error("The iPhone photo converter did not load.");
  }
  const converted = await window.heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.96
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  const baseName = file.name.replace(/\.(heic|heif)$/i, "") || "iphone-photo";
  return new File([blob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: file.lastModified
  });
}

async function preparePhoto(photo) {
  try {
    if (isHeicFile(photo.file)) {
      photo.status = "converting";
      photo.statusLabel = "preparing iPhone photo";
      render();
      photo.file = await convertHeicFile(photo.file);
    }
    photo.preview = URL.createObjectURL(photo.file);
    photo.status = "ready";
    photo.statusLabel = "ready";
  } catch (error) {
    photo.status = "error";
    photo.statusLabel = "try again";
    photo.error = "This iPhone photo couldn’t be converted. Please export it as JPEG and try again.";
    console.error("HEIC conversion failed", error);
  }
  render();
}

function addFiles(fileList) {
  if (promoEntry && !state.session) {
    openAuthDialog("signup");
    return;
  }
  const incoming = [...fileList].filter((file) => file.type.startsWith("image/") || /\.hei(c|f)$/i.test(file.name));
  const remaining = Math.max(0, 20 - state.photos.length);
  const additions = incoming.slice(0, remaining).map((file) => ({
    id: photoId(file),
    analyticsId: crypto.randomUUID(),
    originalFile: file,
    file,
    normalizedFile: null,
    preview: "",
    status: isHeicFile(file) ? "converting" : "preparing",
    statusLabel: isHeicFile(file) ? "preparing iPhone photo" : "preparing",
    referenceOnly: false,
    label: "",
    cleanBaseBlob: null,
    editInstructions: [],
    resultUrl: "",
    error: ""
  }));
  state.photos.push(...additions);
  render();
  additions.forEach((photo) => { void preparePhoto(photo); });
}

function removePhoto(id) {
  const photo = state.photos.find((item) => item.id === id);
  if (photo) {
    URL.revokeObjectURL(photo.preview);
    if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
  }
  state.photos = state.photos.filter((item) => item.id !== id);
  render();
}

function toggleReferenceOnly(id) {
  if (state.processing || state.creativeGenerating) return;
  const photo = state.photos.find((item) => item.id === id);
  if (!photo?.preview) return;
  photo.referenceOnly = !photo.referenceOnly;
  photo.error = "";
  photo.status = photo.referenceOnly ? "reference" : photo.resultBlob ? "complete" : "ready";
  photo.statusLabel = photo.referenceOnly ? "reference only" : photo.resultBlob ? "ready" : "ready";
  render();
}

function removeCreativeReference() {
  if (state.creativeReferenceUrl) URL.revokeObjectURL(state.creativeReferenceUrl);
  state.creativeReference = null;
  state.creativeReferenceUrl = "";
  elements.creativeReference.value = "";
  elements.referenceImage.removeAttribute("src");
  elements.referencePreview.classList.add("hidden");
  elements.referencePicker.classList.remove("hidden");
}

function resetCreativeOutput() {
  state.creativeResults.forEach((result) => URL.revokeObjectURL(result.url));
  state.creativeResults = [];
  elements.creativeResults.innerHTML = "";
  elements.creativeResults.classList.add("hidden");
  elements.creativeSaveAll.classList.add("hidden");
  elements.creativeSaveAll.disabled = true;
  elements.creativeSaveAll.textContent = "SAVE ALL CREATIVE TO PHOTOS";
  elements.creativeCount.textContent = "";
  elements.creativePlaceholder.classList.remove("hidden");
  elements.creativeError.textContent = "";
  elements.creativeError.classList.add("hidden");
}

function renderCreativeResults() {
  mvpQuickSave?.refresh();
  const hasResults = state.creativeResults.length > 0;
  elements.creativePlaceholder.classList.toggle("hidden", hasResults);
  elements.creativeResults.classList.toggle("hidden", !hasResults);
  elements.creativeSaveAll.classList.toggle("hidden", !hasResults);
  elements.creativeSaveAll.disabled = !hasResults || state.creativeGenerating;
  elements.creativeSaveAll.textContent = hasResults
    ? `SAVE ALL CREATIVE TO PHOTOS · ${state.creativeResults.length}`
    : "SAVE ALL CREATIVE TO PHOTOS";
  elements.creativeCount.textContent = hasResults
    ? `${state.creativeResults.length} IMAGE${state.creativeResults.length === 1 ? "" : "S"} KEPT`
    : "";
  elements.creativeResults.innerHTML = state.creativeResults.map((result) => `
    <article class="creative-result-card">
      <img src="${result.url}" alt="Generated ${result.label}">
      <div class="creative-result-meta">
        <span>${result.label.toUpperCase()} · ${String(result.sequence).padStart(2, "0")}</span>
        <div class="output-actions">
          <button type="button" data-save-creative="${result.id}">SAVE TO PHOTOS</button>
          <a href="${result.url}" download="${result.filename}">DOWNLOAD</a>
        </div>
      </div>
    </article>`).join("");
  $$('[data-save-creative]').forEach((button) => button.addEventListener("click", () => {
    const result = state.creativeResults.find((item) => item.id === button.dataset.saveCreative);
    if (!result) return;
    void saveBlobToDevice(result.blob, result.filename, `Dressup Sesh ${result.label}`);
  }));
}

function clearAllPhotos() {
  if (!state.photos.length || state.processing || state.creativeGenerating) return;
  if (!window.confirm("Clear this item and start a new one?")) return;
  state.photos.forEach((photo) => {
    if (photo.preview) URL.revokeObjectURL(photo.preview);
    if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
  });
  state.photos = [];
  state.clientItemId = crypto.randomUUID();
  uncertainGenerationOperations.clear();
  keepActiveItem();
  state.processedCount = 0;
  removeCreativeReference();
  resetCreativeOutput();
  elements.creativeInstructions.value = "";
  elements.listingOutput.textContent = "";
  elements.listingAdditional.value = "";
  elements.listingOutput.classList.add("hidden");
  elements.outputPlaceholder.classList.remove("hidden");
  elements.copyButton.disabled = true;
  elements.listingError.classList.add("hidden");
  elements.input.value = "";
  $("[data-tab='photos']").click();
  window.scrollTo({ top: 0, behavior: "smooth" });
  render();
  void refreshAccess();
}

function render() {
  mvpQuickSave?.refresh();
  renderToolAccess();
  const hasPhotos = state.photos.length > 0;
  const usablePhotos = state.photos.filter((photo) => photo.preview && (!photo.error || photo.resultBlob));
  const productPhotos = usablePhotos.filter((photo) => !photo.referenceOnly);
  const pendingCleanupPhotos = productPhotos.filter((photo) => !photo.resultBlob);
  const isPreparing = state.photos.some((photo) => photo.status === "converting" || photo.status === "preparing");
  elements.grid.classList.toggle("hidden", !hasPhotos);
  elements.actionBar.classList.toggle("hidden", !hasPhotos);
  elements.count.classList.toggle("hidden", !hasPhotos);
  elements.count.textContent = `${state.photos.length} PHOTO${state.photos.length === 1 ? "" : "S"}`;
  elements.process.disabled = toolAccess("photos",state.access).locked || Boolean(state.access?.access_suspended) || !configured || !state.session || !pendingCleanupPhotos.length || state.processing || isPreparing;
  elements.clearAll.disabled = state.processing || state.creativeGenerating;
  elements.process.textContent = state.processing
    ? `PROCESSING ${state.processedCount + 1} OF ${state.processingTotal}…`
    : isPreparing
      ? "PREPARING IPHONE PHOTOS…"
      : pendingCleanupPhotos.length
        ? `REMOVE BACKGROUNDS · ${pendingCleanupPhotos.length}`
        : "ALL PHOTOS READY";
  elements.emptyListing.classList.toggle("hidden", hasPhotos || Boolean(elements.listingOutput.textContent.trim()));
  elements.listingLayout.classList.toggle("hidden", !hasPhotos && !elements.listingOutput.textContent.trim());
  elements.listingButton.disabled = toolAccess("listing",state.access,upgradeAccess).locked || Boolean(state.access?.access_suspended) || !configured || !state.session || !usablePhotos.length || isPreparing || uncertainGenerationOperations.has("listing_copy");
  if (uncertainGenerationOperations.has("listing_copy")) elements.listingButton.textContent = "STATUS CHECK REQUIRED";
  elements.listingNote.classList.toggle("hidden", configured && Boolean(state.session));
  elements.listingNote.textContent = configured ? "Sign in to activate listing generation." : "Listing generation is temporarily unavailable.";
  elements.emptyCreative.classList.toggle("hidden", hasPhotos || state.creativeResults.length > 0);
  elements.creativeLayout.classList.toggle("hidden", !hasPhotos && !state.creativeResults.length);
  elements.creativeGenerate.disabled = toolAccess("creative",state.access).locked || Boolean(state.access?.access_suspended) || !configured || !state.session || !productPhotos.length || isPreparing || state.creativeGenerating || uncertainGenerationOperations.has("creative_image");
  elements.creativeGenerate.textContent = uncertainGenerationOperations.has("creative_image")
    ? "STATUS CHECK REQUIRED" : state.creativeGenerating ? "GENERATING…" : creativeLabels[state.creativeType];
  elements.creativeSaveAll.disabled = !state.creativeResults.length || state.creativeGenerating;
  elements.creativeOutput.classList.toggle("generating", state.creativeGenerating);
  const listingSources = selectPhotosForRequest(usablePhotos, 8, true);
  const creativeSources = selectPhotosForRequest(usablePhotos, 6, false);

  elements.grid.innerHTML = state.photos.map((photo, index) => `
    <article class="photo-card">
      <div class="photo-frame ${state.background === "transparent" ? "checker" : ""}">
        ${(photo.referenceOnly ? photo.preview : photo.resultUrl || photo.preview)
          ? `<img src="${photo.referenceOnly ? photo.preview : photo.resultUrl || photo.preview}" alt="Uploaded product view ${index + 1}">`
          : `<div class="photo-preparing">Preparing<br>iPhone photo…</div>`}
        <span class="photo-status ${photo.referenceOnly ? "reference" : photo.status}">${photo.referenceOnly ? "reference only" : photo.statusLabel || photo.status}</span>
        <button class="remove" data-remove="${photo.id}" aria-label="Remove photo ${index + 1}">×</button>
      </div>
      <div class="photo-meta"><strong>PHOTO ${String(index + 1).padStart(2, "0")}</strong>
      ${photo.referenceOnly
        ? `<span>UNCHANGED</span>`
        : photo.resultUrl
        ? `<span class="photo-actions"><button type="button" data-retry="${photo.id}">${photo.editInstructions?.length ? "RETRY + KEEP EDITS" : "REPROCESS"}</button><button type="button" data-edit="${photo.id}">EDIT</button><a href="${photo.resultUrl}" download="${resultFileName(photo, index)}">DOWNLOAD</a></span>`
        : photo.error
          ? photo.retryBlocked
            ? "<span>STATUS CHECK REQUIRED</span>"
            : `<button class="photo-retry" type="button" data-retry="${photo.id}" ${state.processing ? "disabled" : ""}>TRY AGAIN</button>`
          : `<span>${Math.max(1, Math.round(photo.file.size / 1024))} KB</span>`}</div>
      <label class="photo-label">Label photo<select data-photo-label="${photo.id}" ${state.processing || state.listingGenerating || state.creativeGenerating ? "disabled" : ""}>${["", "Measurements", "Front", "Back", "Details", "Fabric close up", "Brand tag", "Composition tag"].map(label => `<option value="${label}" ${photo.label === label ? "selected" : ""}>${label || "No label"}</option>`).join("")}</select></label>
      <button class="reference-toggle ${photo.referenceOnly ? "selected" : ""}" type="button" data-reference-only="${photo.id}" ${!photo.preview || state.processing || state.creativeGenerating ? "disabled" : ""}>${photo.referenceOnly ? "REFERENCE ONLY ✓" : "MARK REFERENCE ONLY"}</button>
      ${photo.error ? `<p class="error-text">${photo.error}</p>` : ""}
    </article>`).join("") + (state.photos.length < 20 ? `<button class="add-card" id="add-more"><span>+</span>Add more</button>` : "");

  const listingReferences = usablePhotos.filter(isListingReference);
  const referenceGrid = document.querySelector("#listing-reference-grid");
  referenceGrid.innerHTML = listingReferences.length ? listingReferences.map((photo, index) => `<figure><img src="${photo.preview}" alt="Reference photo ${index + 1}"><figcaption>${photo.label || "Reference only"}</figcaption></figure>`).join("") : "<p>Your labeled photos will appear here.</p>";
  elements.sourceStrip.innerHTML = usablePhotos.filter(photo => !photo.referenceOnly).map((photo, index) =>
    `<img class="${photo.referenceOnly ? "reference-source" : ""}" src="${photo.preview}" alt="${photo.referenceOnly ? "Reference-only" : "Product"} listing source ${index + 1}" title="${photo.referenceOnly ? "Reference Only" : "Product photo"}">`).join("") +
    "";

  elements.creativeSourceStrip.innerHTML = creativeSources.map((photo, index) =>
    `<img class="${photo.referenceOnly ? "reference-source" : ""}" src="${photo.preview}" alt="${photo.referenceOnly ? "Reference-only" : "Product"} creative source ${index + 1}" title="${photo.referenceOnly ? "Reference Only" : "Product photo"}">`).join("") +
    (productPhotos.length > creativeSources.length ? `<span>+${productPhotos.length - creativeSources.length}</span>` : "");

  $$('[data-photo-label]').forEach(select => select.addEventListener('change', () => { const photo = state.photos.find(photo => photo.id === select.dataset.photoLabel); if (photo) { photo.label = select.value; render(); } }));
  $$('[data-remove]').forEach((button) => button.addEventListener("click", () => removePhoto(button.dataset.remove)));
  $$('[data-edit]').forEach((button) => button.addEventListener("click", () => { void openPhotoEditor(button.dataset.edit); }));
  $$('[data-retry]').forEach((button) => button.addEventListener("click", () => { void processSinglePhoto(button.dataset.retry); }));
  $$('[data-reference-only]').forEach((button) => button.addEventListener("click", () => toggleReferenceOnly(button.dataset.referenceOnly)));
  $("#add-more")?.addEventListener("click", () => elements.input.click());
  updateWorkflowSignals();
}

function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not save this edit.")), "image/png", 1);
  });
}

function drawEditorStroke(context, stroke, originalCanvas = state.editorOriginalCanvas, background = state.background) {
  if (!stroke?.points?.length) return;
  context.save();
  const restoring = stroke.mode === "restore";
  context.globalCompositeOperation = restoring || background === "white" ? "source-over" : "destination-out";
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = stroke.size;
  const paint = restoring
    ? context.createPattern(originalCanvas, "no-repeat")
    : "#ffffff";
  context.strokeStyle = paint;
  context.fillStyle = paint;
  if (stroke.points.length === 1) {
    context.beginPath();
    context.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(stroke.points[0].x, stroke.points[0].y);
    stroke.points.slice(1).forEach((point) => context.lineTo(point.x, point.y));
    context.stroke();
  }
  context.restore();
}

function normalizeEditorStrokes(strokes, width, height) {
  const scale = Math.max(width, height);
  return strokes.map((stroke) => ({
    mode: stroke.mode,
    size: stroke.size / scale,
    points: stroke.points.map((point) => ({ x: point.x / width, y: point.y / height }))
  }));
}

function denormalizeEditorStrokes(strokes, width, height) {
  const scale = Math.max(width, height);
  return (strokes || []).map((stroke) => ({
    mode: stroke.mode,
    size: stroke.size * scale,
    points: stroke.points.map((point) => ({ x: point.x * width, y: point.y * height }))
  }));
}

async function applySavedPhotoEdits(photo, cleanBlob) {
  if (!photo.editInstructions?.length) return cleanBlob;
  const cleanImage = await createImageBitmap(cleanBlob);
  const originalImage = await createImageBitmap(photo.file);
  const canvas = document.createElement("canvas");
  canvas.width = cleanImage.width;
  canvas.height = cleanImage.height;
  const originalCanvas = document.createElement("canvas");
  originalCanvas.width = canvas.width;
  originalCanvas.height = canvas.height;
  originalCanvas.getContext("2d").drawImage(originalImage, 0, 0, canvas.width, canvas.height);
  const context = canvas.getContext("2d");
  context.drawImage(cleanImage, 0, 0);
  denormalizeEditorStrokes(photo.editInstructions, canvas.width, canvas.height)
    .forEach((stroke) => drawEditorStroke(context, stroke, originalCanvas, state.background));
  cleanImage.close();
  originalImage.close();
  return canvasToPng(canvas);
}

function redrawPhotoEditor() {
  if (!state.editorImage) return;
  const canvas = elements.editorCanvas;
  const context = canvas.getContext("2d");
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(state.editorImage, 0, 0);
  state.editorStrokes.forEach((stroke) => drawEditorStroke(context, stroke));
}

function editorPoint(event) {
  const rect = elements.editorCanvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(elements.editorCanvas.width, (event.clientX - rect.left) * (elements.editorCanvas.width / rect.width))),
    y: Math.max(0, Math.min(elements.editorCanvas.height, (event.clientY - rect.top) * (elements.editorCanvas.height / rect.height)))
  };
}

function beginEditorStroke(event) {
  if (!state.editorImage) return;
  event.preventDefault();
  if (state.editorMode === "move") {
    state.editorPanStart = {
      x: event.clientX,
      y: event.clientY,
      left: elements.editorStage.scrollLeft,
      top: elements.editorStage.scrollTop
    };
    elements.editorStage.classList.add("panning");
    elements.editorCanvas.setPointerCapture?.(event.pointerId);
    return;
  }
  const rect = elements.editorCanvas.getBoundingClientRect();
  const scale = elements.editorCanvas.width / rect.width;
  const stroke = {
    mode: state.editorMode,
    size: Number(elements.editorBrush.value) * scale,
    points: [editorPoint(event)]
  };
  state.editorDrawing = true;
  state.editorCurrentStroke = stroke;
  state.editorStrokes.push(stroke);
  elements.editorCanvas.setPointerCapture?.(event.pointerId);
  drawEditorStroke(elements.editorCanvas.getContext("2d"), stroke);
}

function continueEditorStroke(event) {
  if (state.editorMode === "move" && state.editorPanStart) {
    event.preventDefault();
    elements.editorStage.scrollLeft = state.editorPanStart.left - (event.clientX - state.editorPanStart.x);
    elements.editorStage.scrollTop = state.editorPanStart.top - (event.clientY - state.editorPanStart.y);
    return;
  }
  if (!state.editorDrawing || !state.editorCurrentStroke) return;
  event.preventDefault();
  const previous = state.editorCurrentStroke.points.at(-1);
  const current = editorPoint(event);
  state.editorCurrentStroke.points.push(current);
  drawEditorStroke(elements.editorCanvas.getContext("2d"), {
    mode: state.editorCurrentStroke.mode,
    size: state.editorCurrentStroke.size,
    points: [previous, current]
  });
}

function endEditorStroke(event) {
  if (state.editorPanStart) {
    event.preventDefault();
    state.editorPanStart = null;
    elements.editorStage.classList.remove("panning");
    elements.editorCanvas.releasePointerCapture?.(event.pointerId);
    return;
  }
  if (!state.editorDrawing) return;
  event.preventDefault();
  state.editorDrawing = false;
  state.editorCurrentStroke = null;
  elements.editorCanvas.releasePointerCapture?.(event.pointerId);
}

function releasePhotoEditor() {
  state.editorImage?.close?.();
  state.editorPhotoId = null;
  state.editorImage = null;
  state.editorOriginalCanvas = null;
  state.editorMode = "remove";
  state.editorStrokes = [];
  state.editorDrawing = false;
  state.editorCurrentStroke = null;
  state.editorZoom = 1;
  state.editorBaseDisplayWidth = 0;
  state.editorPanStart = null;
  elements.editorCanvas.style.removeProperty("width");
  elements.editorStage.classList.remove("moving", "panning");
}

function closePhotoEditor() {
  if (elements.editorDialog.open) elements.editorDialog.close();
  else releasePhotoEditor();
}

async function openPhotoEditor(photoId) {
  const photo = state.photos.find((item) => item.id === photoId);
  if (!photo?.resultBlob || state.processing) return;
  releasePhotoEditor();
  state.editorPhotoId = photoId;
  state.editorImage = await createImageBitmap(photo.cleanBaseBlob || photo.resultBlob);
  elements.editorCanvas.width = state.editorImage.width;
  elements.editorCanvas.height = state.editorImage.height;
  const originalImage = await createImageBitmap(photo.file);
  state.editorOriginalCanvas = document.createElement("canvas");
  state.editorOriginalCanvas.width = state.editorImage.width;
  state.editorOriginalCanvas.height = state.editorImage.height;
  state.editorOriginalCanvas.getContext("2d").drawImage(
    originalImage,
    0,
    0,
    state.editorOriginalCanvas.width,
    state.editorOriginalCanvas.height
  );
  originalImage.close();
  state.editorStrokes = denormalizeEditorStrokes(photo.editInstructions, elements.editorCanvas.width, elements.editorCanvas.height);
  setEditorMode("remove");
  redrawPhotoEditor();
  elements.editorDialog.showModal();
  requestAnimationFrame(() => {
    state.editorBaseDisplayWidth = Math.min(elements.editorCanvas.width, Math.max(1, elements.editorStage.clientWidth));
    setEditorZoom(1, false);
    elements.editorStage.scrollTo({ top: 0, left: 0 });
  });
}

function setEditorMode(mode) {
  state.editorMode = ["remove", "restore", "move"].includes(mode) ? mode : "remove";
  elements.editorRemove.classList.toggle("selected", state.editorMode === "remove");
  elements.editorRestore.classList.toggle("selected", state.editorMode === "restore");
  elements.editorMove.classList.toggle("selected", state.editorMode === "move");
  elements.editorStage.classList.toggle("moving", state.editorMode === "move");
}

function setEditorZoom(value, keepCenter = true) {
  if (!state.editorBaseDisplayWidth) return;
  const nextZoom = Math.max(1, Math.min(4, Number(value) || 1));
  const stage = elements.editorStage;
  const centerX = stage.scrollLeft + stage.clientWidth / 2;
  const centerY = stage.scrollTop + stage.clientHeight / 2;
  const previousZoom = state.editorZoom || 1;
  state.editorZoom = nextZoom;
  elements.editorCanvas.style.width = `${Math.round(state.editorBaseDisplayWidth * nextZoom)}px`;
  elements.editorZoom.value = String(Math.round(nextZoom * 100));
  elements.editorZoomOutput.textContent = `${Math.round(nextZoom * 100)}%`;
  if (keepCenter) {
    requestAnimationFrame(() => {
      stage.scrollLeft = centerX * (nextZoom / previousZoom) - stage.clientWidth / 2;
      stage.scrollTop = centerY * (nextZoom / previousZoom) - stage.clientHeight / 2;
    });
  }
}

async function applyPhotoEdit() {
  const photo = state.photos.find((item) => item.id === state.editorPhotoId);
  if (!photo || !state.editorImage) return;
  elements.editorApply.disabled = true;
  elements.editorApply.textContent = "SAVING…";
  try {
    let outputCanvas = elements.editorCanvas;
    if (state.background === "white") {
      outputCanvas = document.createElement("canvas");
      outputCanvas.width = elements.editorCanvas.width;
      outputCanvas.height = elements.editorCanvas.height;
      const context = outputCanvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
      context.drawImage(elements.editorCanvas, 0, 0);
    }
    const editedBlob = await canvasToPng(outputCanvas);
    if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
    photo.editInstructions = normalizeEditorStrokes(
      state.editorStrokes,
      elements.editorCanvas.width,
      elements.editorCanvas.height
    );
    photo.resultBlob = editedBlob;
    photo.resultUrl = URL.createObjectURL(editedBlob);
    photo.status = "complete";
    photo.statusLabel = "edited";
    closePhotoEditor();
    render();
  } finally {
    elements.editorApply.disabled = false;
    elements.editorApply.textContent = "APPLY EDIT";
  }
}

function canvasToJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not prepare this photo.")), "image/jpeg", quality);
  });
}

async function prepareBackgroundImage(source) {
  let image = null;
  let objectUrl = "";
  let maxDimension = 2400;
  let quality = 0.94;
  let blob = null;

  try {
    if (typeof window.createImageBitmap === "function") {
      try {
        // Apply phone-camera EXIF orientation before the pixels leave the
        // browser. Canvas re-encoding below then strips the orientation tag.
        image = await window.createImageBitmap(source, { imageOrientation: "from-image" });
      } catch {
        // Older Safari/WebViews may not support the imageOrientation option.
        // HTMLImageElement decoding provides the safest available fallback.
      }
    }

    if (!image) {
      objectUrl = URL.createObjectURL(source);
      const fallbackImage = new Image();
      fallbackImage.decoding = "async";
      fallbackImage.src = objectUrl;
      await fallbackImage.decode();
      image = fallbackImage;
    }

    const sourceWidth = image.width || image.naturalWidth;
    const sourceHeight = image.height || image.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error("Could not read this photo.");

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare this photo.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await canvasToJpeg(canvas, quality);
      if (blob.size <= 3.75 * 1024 * 1024) break;
      maxDimension = Math.round(maxDimension * 0.88);
      quality = Math.max(0.78, quality - 0.04);
    }
  } finally {
    if (typeof image?.close === "function") image.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  if (!blob || blob.size > 4 * 1024 * 1024) throw new Error("Could not prepare this photo.");
  const baseName = (source.name || "product-photo").replace(/\.[^.]+$/, "") || "product-photo";
  return new File([blob], `${baseName}-normalized.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now()
  });
}

async function applySelectedPhotoBackground(cleanedBlob) {
  if (state.background === "transparent") return cleanedBlob;
  const image = await createImageBitmap(cleanedBlob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
    return await canvasToPng(canvas);
  } finally {
    image.close();
  }
}

async function removeBackgroundInCloud(photo) {
  if (!state.session) throw new Error("Sign in again before cleaning photos.");
  // Cache the normalized bytes for this item. Reprocess must send the exact
  // same pixels instead of creating a newly encoded variation each time.
  const compactImage = photo.normalizedFile || await prepareBackgroundImage(photo.file);
  photo.normalizedFile = compactImage;
  const form = new FormData();
  form.append("image", compactImage, compactImage.name || "product-photo");
  form.append("client_item_id", state.clientItemId);
  form.append("client_photo_id", photo.analyticsId);

  const response = await runGeneration(form, "background_remove", photo.analyticsId);
  return applySelectedPhotoBackground(await response.blob());
}

async function processPhotos() {
  const processablePhotos = state.photos.filter((photo) => photo.preview && !photo.referenceOnly && !photo.error && !photo.resultBlob);
  if (!processablePhotos.length || state.processing) return;
  state.processing = true;
  state.processedCount = 0;
  state.processingTotal = processablePhotos.length;
  processablePhotos.forEach((photo) => { photo.status = "queued"; photo.statusLabel = "queued"; photo.error = ""; });
  render();

  for (const [index, photo] of processablePhotos.entries()) {
    state.processedCount = index;
    photo.status = "processing";
    photo.statusLabel = "uploading securely";
    render();
    try {
      const cleanedBlob = await removeBackgroundInCloud(photo);
      if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
      photo.cleanBaseBlob = cleanedBlob;
      photo.resultBlob = await applySavedPhotoEdits(photo, cleanedBlob);
      photo.resultUrl = URL.createObjectURL(photo.resultBlob);
      photo.status = "complete";
      photo.statusLabel = photo.editInstructions?.length ? "edited" : "ready";
    } catch (error) {
      photo.status = "error";
      photo.statusLabel = "try again";
      photo.error = error?.message || "Couldn’t process this photo. Please try again.";
      console.error("Cloud background removal failed", error);
    }
    render();
  }
  state.processing = false;
  state.processedCount = 0;
  state.processingTotal = 0;
  render();
  await refreshAccess();
}

async function processSinglePhoto(photoId) {
  const photo = state.photos.find((item) => item.id === photoId);
  if (state.access?.access_suspended) { openBilling("Subscribe to continue using Studio."); return; }
  if (!photo || photo.referenceOnly || photo.retryBlocked || state.processing) return;

  state.processing = true;
  state.processedCount = 0;
  state.processingTotal = 1;
  const previousBlob = photo.resultBlob || null;
  const previousUrl = photo.resultUrl || "";
  const previousCleanBase = photo.cleanBaseBlob || null;
  photo.error = "";
  photo.status = "processing";
  photo.statusLabel = "uploading securely";
  render();

  try {
    if (!photo.preview) {
      photo.file = photo.originalFile;
      await preparePhoto(photo);
      if (!photo.preview || photo.error) throw new Error(photo.error || "This photo could not be prepared.");
      photo.status = "processing";
      photo.statusLabel = "uploading securely";
      photo.error = "";
      render();
    }
    const cleanedBlob = await removeBackgroundInCloud(photo);
    const nextResultBlob = await applySavedPhotoEdits(photo, cleanedBlob);
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    photo.cleanBaseBlob = cleanedBlob;
    photo.resultBlob = nextResultBlob;
    photo.resultUrl = URL.createObjectURL(photo.resultBlob);
    photo.status = "complete";
    photo.statusLabel = photo.editInstructions?.length ? "edited" : "ready";
  } catch (error) {
    photo.cleanBaseBlob = previousCleanBase;
    photo.resultBlob = previousBlob;
    photo.resultUrl = previousUrl;
    photo.status = "error";
    photo.statusLabel = "try again";
    photo.error = error?.message || "Couldn’t process this photo. Please try again.";
    console.error("Single photo cleanup failed", error);
  } finally {
    state.processing = false;
    state.processedCount = 0;
    state.processingTotal = 0;
    render();
    await refreshAccess();
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function saveBlobToDevice(blob, filename, title) {
  const file = new File([blob], filename, { type: recordMimeType(blob, filename) });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  triggerDownload(blob, filename);
}

function savableRecordPhotos() {
  return state.photos
    .map((photo, index) => ({ photo, index }))
    .map(({ photo, index }) => {
      const archiveBlob = photo.referenceOnly ? photo.originalFile || photo.file : photo.resultBlob;
      const shareBlob = photo.referenceOnly ? photo.file : photo.resultBlob;
      if (!archiveBlob || !shareBlob) return null;
      return {
        photo,
        index,
        archiveBlob,
        shareBlob,
        archiveFilename: photo.referenceOnly ? referenceFileName(photo, index, archiveBlob) : resultFileName(photo, index),
        shareFilename: photo.referenceOnly ? referenceFileName(photo, index, shareBlob) : resultFileName(photo, index)
      };
    })
    .filter(Boolean);
}

function originalRecordPhotos() {
  return state.photos
    .map((photo, index) => ({
      photo,
      index,
      archiveBlob: photo.originalFile || photo.file,
      shareBlob: photo.file || photo.originalFile
    }))
    .filter(({ archiveBlob, shareBlob }) => Boolean(archiveBlob && shareBlob))
    .map(({ photo, index, archiveBlob, shareBlob }) => ({
      photo,
      index,
      archiveBlob,
      shareBlob,
      archiveFilename: originalFileName(photo, index, archiveBlob),
      shareFilename: originalFileName(photo, index, shareBlob)
    }));
}

async function createFreshPhotoCopy(blob, filename) {
  let drawable = null;
  let objectUrl = "";

  try {
    if (typeof window.createImageBitmap === "function") {
      try {
        drawable = await window.createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch {
        // Fall back to an HTML image for browsers that do not support the
        // imageOrientation option on createImageBitmap.
      }
    }

    if (!drawable) {
      objectUrl = URL.createObjectURL(blob);
      const image = new Image();
      image.decoding = "async";
      image.src = objectUrl;
      await image.decode();
      drawable = image;
    }

    const width = drawable.width || drawable.naturalWidth;
    const height = drawable.height || drawable.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(drawable, 0, 0, width, height);

    const outputType = blob.type === "image/png" ? "image/png" : "image/jpeg";
    const copiedBlob = await new Promise((resolve) => {
      canvas.toBlob(resolve, outputType, outputType === "image/jpeg" ? 0.98 : undefined);
    });
    if (!copiedBlob) throw new Error("The original photo copy could not be created.");

    const extension = outputType === "image/png" ? "png" : "jpg";
    const copiedFilename = `${filename.replace(/\.[^.]+$/, "")}.${extension}`;
    return new File([copiedBlob], copiedFilename, {
      type: outputType,
      lastModified: Date.now()
    });
  } finally {
    if (typeof drawable?.close === "function") drawable.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

async function saveAllPhotosToPhone() {
  const records = savableRecordPhotos().filter(({ photo }) => !photo.referenceOnly);
  if (!records.length) return;
  const files = records.map(({ shareBlob, shareFilename }) => new File(
    [shareBlob],
    shareFilename,
    { type: recordMimeType(shareBlob, shareFilename) }
  ));

  if (!navigator.share || !navigator.canShare?.({ files })) {
    window.alert("This device cannot open several photos at once. Use the computer button to download the complete ZIP instead.");
    return;
  }

  elements.saveAllMobile.disabled = true;
  elements.saveAllMobile.classList.add("working");
  elements.saveAllMobile.setAttribute("aria-label", "Opening all edited photos on this phone");
  try {
    await navigator.share({ files, title: "Dressup Sesh edited product photos" });
    elements.saveAllMobile.classList.add("complete");
  } catch (error) {
    if (error?.name !== "AbortError") {
      window.alert("The photos could not be opened for saving. Use the computer button to download the complete ZIP instead.");
    }
  } finally {
    elements.saveAllMobile.classList.remove("working");
    elements.saveAllMobile.setAttribute("aria-label", "Save all edited photos to phone");
    setTimeout(() => elements.saveAllMobile.classList.remove("complete"), 1400);
    updateWorkflowSignals();
  }
}

async function saveSingleOriginalPhoto(photoId) {
  const index = state.photos.findIndex((photo) => photo.id === photoId);
  const photo = state.photos[index];
  // Safari's Web Share API does not reliably accept HEIC files created from
  // browser memory. `photo.file` is the prepared JPEG for HEIC uploads and is
  // otherwise the untouched uploaded file. The exact upload remains available
  // as `originalFile` in Download Record Set.
  const shareableOriginal = photo?.file || photo?.originalFile;
  if (!shareableOriginal) return;
  try {
    const filename = originalFileName(photo, index, shareableOriginal);
    const freshCopy = await createFreshPhotoCopy(shareableOriginal, filename);
    await saveBlobToDevice(
      freshCopy,
      freshCopy.name,
      photo.referenceOnly ? "Dressup Sesh reference photo copy" : "Dressup Sesh original photo copy"
    );
  } catch {
    window.alert("This original photo copy could not be prepared. The exact upload is still available in Download Record Set.");
  }
}

async function saveAllOriginalPhotos() {
  const originals = originalRecordPhotos();
  if (!originals.length) return;
  elements.saveOriginals.disabled = true;
  elements.saveOriginals.textContent = "PREPARING COPIES…";
  let files;
  try {
    files = [];
    for (const { shareBlob, shareFilename } of originals) {
      files.push(await createFreshPhotoCopy(shareBlob, shareFilename));
    }
  } catch {
    window.alert("The original photo copies could not be prepared. The exact uploads are still available in Download Record Set.");
    render();
    return;
  }
  if (!navigator.share || !navigator.canShare?.({ files })) {
    window.alert("This device cannot save several originals at once. Hold an individual photo and choose Save to Photos, or use Download Record Set.");
    render();
    return;
  }
  elements.saveOriginals.textContent = "OPENING ORIGINALS…";
  try {
    await navigator.share({ files, title: "Dressup Sesh original photo copies" });
  } catch (error) {
    if (error?.name !== "AbortError") {
      window.alert("The original photos could not be opened together. Please save them individually.");
    }
  } finally {
    render();
  }
}

async function saveAllCreativePhotos() {
  if (!state.creativeResults.length) return;
  const files = state.creativeResults
    .slice()
    .reverse()
    .map((result) => new File([result.blob], result.filename, { type: result.blob.type || "image/jpeg" }));

  if (!navigator.share || !navigator.canShare?.({ files })) {
    window.alert("This device cannot open several creative images at once. Use each image’s Save to Photos button instead.");
    return;
  }

  elements.creativeSaveAll.disabled = true;
  elements.creativeSaveAll.textContent = "OPENING CREATIVE IMAGES…";
  try {
    await navigator.share({ files, title: "Dressup Sesh creative images" });
  } catch (error) {
    if (error?.name !== "AbortError") {
      window.alert("The creative images could not be opened together. Please save them individually.");
    }
  } finally {
    renderCreativeResults();
  }
}

async function downloadAllPhotos() {
  const records = savableRecordPhotos();
  if (!records.length || typeof window.JSZip !== "function") return;

  elements.downloadAll.disabled = true;
  elements.downloadAll.textContent = "PACKAGING…";
  try {
    const zip = new window.JSZip();
    records.forEach(({ archiveBlob, archiveFilename }) => {
      zip.file(archiveFilename, archiveBlob);
    });
    const zipBlob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
    triggerDownload(zipBlob, "dressup-sesh-product-photo-records.zip");
  } finally {
    render();
  }
}

async function saveAllItemAssets() {
  if (typeof window.JSZip !== "function") {
    window.alert("Save All is temporarily unavailable. Please try again.");
    return;
  }
  const hasListing = Boolean(elements.listingOutput.textContent.trim());
  if (!state.photos.length && !state.creativeResults.length && !hasListing) return;

  elements.saveAllAssets.disabled = true;
  elements.saveAllAssets.classList.add("working");
  elements.saveAllAssets.setAttribute("aria-label", "Preparing all item assets");
  try {
    const zip = new window.JSZip();
    const originals = zip.folder("01-original-photos");
    const edited = zip.folder("02-edited-photos");
    const creative = zip.folder("03-creative-images");

    state.photos.forEach((photo, index) => {
      const source = photo.originalFile || photo.file;
      if (source) originals.file(originalFileName(photo, index, source), source);
      if (photo.resultBlob) edited.file(resultFileName(photo, index), photo.resultBlob);
    });
    state.creativeResults.slice().reverse().forEach((result) => {
      creative.file(result.filename, result.blob);
    });
    if (hasListing) zip.file("04-listing-copy.txt", `${elements.listingOutput.textContent.trim()}\n`);

    const blob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
    triggerDownload(blob, "dressup-sesh-item-assets.zip");
    elements.saveAllAssets.classList.add("complete");
  } catch (error) {
    console.error("Save All failed", error);
    window.alert("The item assets could not be packaged. Please try again.");
  } finally {
    elements.saveAllAssets.classList.remove("working");
    elements.saveAllAssets.setAttribute("aria-label", "Save all item assets");
    setTimeout(() => elements.saveAllAssets.classList.remove("complete"), 1400);
    updateWorkflowSignals();
  }
}

async function prepareListingImage(source) {
  const image = await createImageBitmap(source);
  const maxDimension = 1800;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Could not prepare this photo for listing analysis.")),
      "image/jpeg",
      0.84
    );
  });
}

function selectEvenly(photos, maximum) {
  if (photos.length <= maximum) return [...photos];
  const lastIndex = photos.length - 1;
  return Array.from({ length: maximum }, (_, index) => {
    const sourceIndex = Math.round((index * lastIndex) / (maximum - 1));
    return photos[sourceIndex];
  });
}

function isListingReference(photo) { return photo.referenceOnly || Boolean(photo.label); }

function selectPhotosForRequest(photos, maximum, referenceFirst = true) {
  if (!referenceFirst) return selectEvenly(photos.filter(photo => !photo.referenceOnly), maximum);
  const references = photos.filter(isListingReference);
  const products = photos.filter((photo) => !isListingReference(photo));
  const reservedReferences = Math.min(references.length, Math.floor(maximum / 2));
  const selectedReferences = selectEvenly(references, reservedReferences);
  const selectedProducts = selectEvenly(products, Math.min(products.length, maximum - selectedReferences.length));
  const remaining = maximum - selectedReferences.length - selectedProducts.length;
  const extraReferences = remaining > 0
    ? references.filter((photo) => !selectedReferences.includes(photo)).slice(0, remaining)
    : [];
  return referenceFirst
    ? [...selectedReferences, ...extraReferences, ...selectedProducts]
    : [...selectedProducts, ...selectedReferences, ...extraReferences];
}

function cleanListingText(value = "") {
  return String(value)
    .replace(/\r\n/g, "\n")
    .replace(/\*/g, "")
    .replace(/^[ \t]*Title[ \t]*:[ \t]*/gim, "")
    .replace(/^[ \t]*Description[ \t]*:[ \t]*/gim, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function createListing() {
  if (uncertainGenerationOperations.has("listing_copy")) {
    void recoverRecentGenerations();
    return;
  }
  if (!configured || !state.session || !state.photos.length) {
    if (!state.session) elements.authDialog.showModal();
    return;
  }
  elements.listingError.classList.add("hidden");
  state.listingGenerating = true;
  elements.listingButton.disabled = true;
  elements.listingButton.textContent = "WRITING LISTING…";
  updateWorkflowSignals();
  const body = new FormData();
  body.append("client_item_id", state.clientItemId);
  const additionalInfo = elements.listingAdditional.value.trim();
  if (additionalInfo) body.append("additional_info", additionalInfo);
  const usablePhotos = state.photos.filter((photo) => photo.preview && !photo.error);
  const selectedPhotos = selectPhotosForRequest(usablePhotos, 8, true);
  const referenceCount = selectedPhotos.filter(isListingReference).length;
  body.append("reference_count", String(referenceCount));
  try {
    for (const [index, photo] of selectedPhotos.entries()) {
      elements.listingButton.textContent = `PREPARING ${index + 1} OF ${selectedPhotos.length}…`;
      const source = isListingReference(photo) ? photo.file : photo.resultBlob || photo.file;
      const compactImage = await prepareListingImage(source);
      const role = isListingReference(photo) ? "reference" : "product";
      body.append("images", compactImage, `${role}-${index + 1}.jpg`);
    }
    elements.listingButton.textContent = "WRITING LISTING…";
    const monthlyCopy = !state.access?.paid && !state.access?.owner && upgradeAccess && (!upgradeAccess.trial_active || state.access.copy_remaining===0 || (state.access.items_remaining===0&&!state.access.current_item_started));
    if(monthlyCopy)body.set('client_item_id',await monthlyCopyId());
    const response = await runGeneration(body, "listing_copy");
    const data = await response.json();
    if(monthlyCopy)await refreshAccess();else applyAccess(data.access);
    window.dispatchEvent(new Event("studio:allowances-refresh"));
    const listing = cleanListingText(data.listing);
    elements.listingOutput.textContent = listing;
    elements.listingOutput.classList.remove("hidden");
    elements.outputPlaceholder.classList.add("hidden");
    elements.copyButton.disabled = !listing;
  } catch (error) {
    elements.listingError.textContent = error?.message || "The listing could not be generated. Please try again.";
    elements.listingError.classList.remove("hidden");
  } finally {
    state.listingGenerating = false;
    elements.listingButton.disabled = toolAccess("listing",state.access,upgradeAccess).locked || Boolean(state.access?.access_suspended) || uncertainGenerationOperations.has("listing_copy");
    elements.listingButton.textContent = uncertainGenerationOperations.has("listing_copy") ? "STATUS CHECK REQUIRED" : "CREATE LISTING COPY";
    updateWorkflowSignals();
  }
}

function base64ToBlob(value, mimeType = "image/jpeg") {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
}

async function generateCreativeImage() {
  if (uncertainGenerationOperations.has("creative_image")) {
    void recoverRecentGenerations();
    return;
  }
  if (!configured || !state.session || !state.photos.length || state.creativeGenerating) return;
  const usablePhotos = state.photos.filter((photo) => photo.preview && !photo.error);
  const productPhotos = usablePhotos.filter((photo) => !photo.referenceOnly);
  if (!productPhotos.length) return;

  state.creativeGenerating = true;
  elements.creativeError.classList.add("hidden");
  render();
  const body = new FormData();
  body.append("client_item_id", state.clientItemId);
  body.append("type", state.creativeType);
  body.append("instructions", elements.creativeInstructions.value.trim());

  try {
    const selectedPhotos = selectPhotosForRequest(usablePhotos, 6, false);
    const selectedProductCount = selectedPhotos.filter((photo) => !photo.referenceOnly).length;
    body.append("product_count", String(selectedProductCount));
    for (const [index, photo] of selectedPhotos.entries()) {
      elements.creativeGenerate.textContent = `PREPARING SOURCE ${index + 1} OF ${selectedPhotos.length}…`;
      const compactImage = await prepareListingImage(photo.file);
      const role = "product";
      body.append("images", compactImage, `${role}-${index + 1}.jpg`);
    }

    if (state.creativeReference) {
      elements.creativeGenerate.textContent = "PREPARING REFERENCE…";
      const compactReference = await prepareListingImage(state.creativeReference);
      body.append("reference", compactReference, "creative-reference.jpg");
    }

    elements.creativeGenerate.textContent = "GENERATING…";
    const response = await runGeneration(body, "creative_image");

    const data = await response.json();
    applyAccess(data.access);
    if (!data.image) throw new Error("The image generator returned no image. Please try again.");
    const blob = base64ToBlob(data.image, data.mimeType || "image/jpeg");
    const sequence = state.creativeResults.length + 1;
    const extension = blob.type === "image/png" ? "png" : "jpg";
    const type = state.creativeType;
    state.creativeResults.unshift({
      id: crypto.randomUUID(),
      sequence,
      type,
      label: creativeLabels[type].replace(/^GENERATE /, "").toLowerCase(),
      blob,
      url: URL.createObjectURL(blob),
      filename: `dressup-sesh-${type.replaceAll("_", "-")}-${String(sequence).padStart(2, "0")}.${extension}`
    });
    renderCreativeResults();
  } catch (error) {
    elements.creativeError.textContent = error?.message || "The creative image could not be generated. Please try again.";
    elements.creativeError.classList.remove("hidden");
  } finally {
    state.creativeGenerating = false;
    render();
  }
}

function chooseProductPhotos() {
  if (promoEntry && !state.session) {
    openAuthDialog("signup");
    return;
  }
  elements.input.click();
}

elements.dropzone.addEventListener("click", event => {
  if (event.target !== elements.input) chooseProductPhotos();
});
elements.dropzone.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  chooseProductPhotos();
});
elements.dropzone.addEventListener("dragover", (event) => { event.preventDefault(); elements.dropzone.classList.add("dragging"); });
elements.dropzone.addEventListener("dragleave", () => elements.dropzone.classList.remove("dragging"));
elements.dropzone.addEventListener("drop", (event) => { event.preventDefault(); elements.dropzone.classList.remove("dragging"); addFiles(event.dataTransfer.files); });
elements.input.addEventListener("change", () => { addFiles(elements.input.files); elements.input.value = ""; });
elements.process.addEventListener("click", processPhotos);
elements.saveAllAssets.addEventListener("click", saveAllItemAssets);
if (!window.DRESSUP_HANDLES_PHONE_SAVE) elements.saveAllMobile.addEventListener("click", saveAllPhotosToPhone);
elements.clearAll.addEventListener("click", clearAllPhotos);
elements.listingButton.addEventListener("click", createListing);
function startFromEmptyTool() {
  if (!promoEntry || state.session) $("[data-tab='photos']").click();
  chooseProductPhotos();
}
elements.emptyListing.addEventListener("click", startFromEmptyTool);
elements.emptyCreative.addEventListener("click", startFromEmptyTool);
elements.creativeGenerate.addEventListener("click", generateCreativeImage);
elements.creativeSaveAll.addEventListener("click", saveAllCreativePhotos);
elements.editorCanvas.addEventListener("pointerdown", beginEditorStroke);
elements.editorCanvas.addEventListener("pointermove", continueEditorStroke);
elements.editorCanvas.addEventListener("pointerup", endEditorStroke);
elements.editorCanvas.addEventListener("pointercancel", endEditorStroke);
elements.editorBrush.addEventListener("input", () => { elements.editorBrushOutput.textContent = elements.editorBrush.value; });
elements.editorRemove.addEventListener("click", () => setEditorMode("remove"));
elements.editorRestore.addEventListener("click", () => setEditorMode("restore"));
elements.editorMove.addEventListener("click", () => setEditorMode("move"));
elements.editorZoom.addEventListener("input", () => setEditorZoom(Number(elements.editorZoom.value) / 100));
elements.editorZoomOut.addEventListener("click", () => setEditorZoom(state.editorZoom - 0.25));
elements.editorZoomIn.addEventListener("click", () => setEditorZoom(state.editorZoom + 0.25));
elements.editorUndo.addEventListener("click", () => {
  state.editorStrokes.pop();
  redrawPhotoEditor();
});
elements.editorReset.addEventListener("click", () => {
  state.editorStrokes = [];
  redrawPhotoEditor();
});
elements.editorCancel.addEventListener("click", closePhotoEditor);
elements.editorApply.addEventListener("click", () => {
  void applyPhotoEdit().catch((error) => window.alert(error?.message || "Could not save this edit."));
});
elements.editorDialog.addEventListener("close", releasePhotoEditor);
elements.copyButton.addEventListener("click", async () => {
  await navigator.clipboard.writeText(elements.listingOutput.textContent);
  elements.copyButton.classList.add("complete");
  elements.copyButton.setAttribute("aria-label", "Listing text copied");
  setTimeout(() => {
    elements.copyButton.classList.remove("complete");
    elements.copyButton.setAttribute("aria-label", "Copy listing text");
  }, 1200);
});

$$('[data-tab]').forEach((button) => button.addEventListener("click", () => {
  $$('[data-tab]').forEach((item) => item.classList.toggle("active", item === button));
  const activeTab = button.dataset.tab;
  elements.photosPanel.classList.toggle("hidden", activeTab !== "photos");
  elements.listingPanel.classList.toggle("hidden", activeTab !== "listing");
  elements.creativePanel.classList.toggle("hidden", activeTab !== "creative");
  document.getElementById('upgrade-panel').classList.toggle('hidden', activeTab !== 'upgrade');
  const url = new URL(location.href); url.searchParams.set('tab', activeTab); history.replaceState(null,'',url);
  if (promoEntry) {
    $("#studio-promo-samples").open = false;
    $$("[data-promo-sample]").forEach(sample => { sample.hidden = sample.dataset.promoSample !== activeTab; });
    showPromoState();
  }
  renderToolAccess();
}));

$$('[data-creative-type]').forEach((button) => button.addEventListener("click", () => {
  if (state.creativeGenerating) return;
  state.creativeType = button.dataset.creativeType;
  $$('[data-creative-type]').forEach((item) => item.classList.toggle("selected", item === button));
  render();
}));

elements.referencePicker.addEventListener("click", () => elements.creativeReference.click());
elements.removeReference.addEventListener("click", removeCreativeReference);
elements.creativeReference.addEventListener("change", async () => {
  let file = elements.creativeReference.files?.[0];
  if (!file) return;
  try {
    elements.referencePicker.innerHTML = "<strong>PREPARING REFERENCE…</strong>";
    if (isHeicFile(file)) file = await convertHeicFile(file);
    removeCreativeReference();
    state.creativeReference = file;
    state.creativeReferenceUrl = URL.createObjectURL(file);
    elements.referenceImage.src = state.creativeReferenceUrl;
    elements.referencePicker.classList.add("hidden");
    elements.referencePreview.classList.remove("hidden");
  } catch (error) {
    elements.creativeError.textContent = "That reference photo could not be prepared. Please try a JPG or PNG.";
    elements.creativeError.classList.remove("hidden");
  } finally {
    elements.referencePicker.innerHTML = "<span>+</span><strong>Add inspiration photo</strong><small>JPG, PNG, WEBP or HEIC</small>";
  }
});

$$('[data-background]').forEach((button) => button.addEventListener("click", () => {
  if (state.processing || state.background === button.dataset.background) return;
  state.background = button.dataset.background;
  state.photos.forEach((photo) => {
    if (!photo.resultBlob) return;
    if (photo.resultUrl) URL.revokeObjectURL(photo.resultUrl);
    photo.cleanBaseBlob = null;
    photo.resultBlob = null;
    photo.resultUrl = "";
    photo.status = "ready";
    photo.statusLabel = "ready";
  });
  $$('[data-background]').forEach((item) => item.classList.toggle("selected", item === button));
  render();
}));

function openAuthDialog(action) {
  authMode = action === "signup" ? "signup" : "";
  if (action === "subscribe") setPendingAuthAction("subscribe");
  if (action === "trial" || action === "signup") setPendingAuthAction("");
  updateAuthDialogCopy();
  elements.authMessage.textContent = "";
  if (state.pendingConfirmationEmail) {
    elements.authEmail.value = state.pendingConfirmationEmail;
    elements.resendButton.classList.remove("hidden");
  }
  if (!elements.authDialog.open) elements.authDialog.showModal();
}

function openPromoPrompt() {
  const dialog = $("#studio-promo-dialog");
  writeSessionValue(PROMO_SEEN_KEY, "1");
  if (!dialog.open) dialog.showModal();
}

$("#studio-promo-signup").addEventListener("click", () => openAuthDialog("signup"));
$("#studio-promo-close").addEventListener("click", () => $("#studio-promo-dialog").close());
$("#studio-promo-explore").addEventListener("click", () => $("#studio-promo-dialog").close());
$("#studio-promo-create").addEventListener("click", () => {
  $("#studio-promo-dialog").close();
  openAuthDialog("signup");
});
$("#studio-promo-signin").addEventListener("click", () => {
  $("#studio-promo-dialog").close();
  openAuthDialog();
});
$("#auth-signin-instead").addEventListener("click", () => openAuthDialog());

elements.gateSignIn.addEventListener("click", () => openAuthDialog());
elements.gateCreate.addEventListener("click", event => {
  event.preventDefault();
  openAuthDialog("signup");
});

elements.authButton.addEventListener("click", async () => {
  if (state.session && supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      openAuthDialog();
      elements.authMessage.textContent = "Sign-out could not finish. Please try again.";
      return;
    }
    upgradeController?.destroy();
    window.location.replace("/?view=landing");
  } else {
    openAuthDialog();
  }
});

$("#dialog-close").addEventListener("click", () => elements.authDialog.close());
$("#paywall-close").addEventListener("click", () => elements.paywallDialog.close());
$("#paywall-done").addEventListener("click", () => elements.paywallDialog.close());
elements.billingClose.addEventListener("click", () => elements.billingDialog.close());
elements.planButton.addEventListener("click", () => openBilling());
elements.usagePill.addEventListener("click", () => openBilling());
elements.paywallSubscribe.addEventListener("click", () => beginCheckout("create-checkout-session", elements.paywallSubscribe));
elements.billingSubscribe.addEventListener("click", () => beginCheckout("create-checkout-session", elements.billingSubscribe));
elements.billingAddCredits.addEventListener("click", () => beginCheckout("create-credit-checkout-session", elements.billingAddCredits));
$("#refund-subscribe")?.addEventListener("click", () => openBilling("Your membership was refunded. Subscribe to continue using Studio."));
$("#refund-manage-billing")?.addEventListener("click", () => elements.billingManage.click());
elements.billingManage.addEventListener("click", async () => {
  const original = elements.billingManage.textContent;
  elements.billingManage.disabled = true;
  elements.billingManage.textContent = "OPENING BILLING…";
  elements.billingMessage.textContent = "";
  try {
    const data = await invokeStudioFunction("create-customer-portal");
    if (!data.url) throw new Error("The billing portal did not return a link.");
    window.location.assign(data.url);
  } catch (error) {
    elements.billingMessage.textContent = error.message || "Billing could not be opened.";
    elements.billingManage.disabled = false;
    elements.billingManage.textContent = original;
  }
});
elements.billingProWaitlist.addEventListener("click", () => {
  void joinProWaitlist(state.session?.user?.email || "", elements.billingProWaitlist, elements.billingMessage);
});

$$('[data-open-plan]').forEach((button) => button.addEventListener("click", () => {
  const action = button.dataset.openPlan;
  if (action === "trial") {
    if (state.session) window.location.hash = "top";
    else openAuthDialog("trial");
    return;
  }
  if (!state.session) {
    openAuthDialog(action === "subscribe" ? "subscribe" : undefined);
    return;
  }
  if (action === "subscribe") {
    void beginCheckout("create-checkout-session", button);
    return;
  }
  if (action === "credits") {
    if (!state.access?.paid) {
      openBilling("Creative packs are available with an active Private Beta subscription.");
      return;
    }
    void beginCheckout("create-credit-checkout-session", button);
  }
}));

elements.proWaitlistForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = elements.proWaitlistEmail.value.trim();
  const button = elements.proWaitlistForm.querySelector("button");
  if (await joinProWaitlist(email, button, elements.proWaitlistMessage)) {
    elements.proWaitlistForm.reset();
    elements.proWaitlistForm.hidden = true;
  }
});

elements.authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (authMode === "signup") {
    await createStudioAccount();
    return;
  }
  if (!supabase) return;
  const captchaToken = getCaptchaToken(authCaptcha, elements.authMessage);
  if (captchaToken === null) return;
  elements.authMessage.textContent = "Signing in…";
  const { error } = await supabase.auth.signInWithPassword({
    email: elements.authEmail.value.trim(),
    password: elements.authPassword.value,
    options: { captchaToken },
  });
  authCaptcha.reset();
  if (error) {
    elements.authMessage.textContent = error.message;
  } else {
    elements.authMessage.textContent = "Signed in.";
    setTimeout(() => elements.authDialog.close(), 450);
  }
});

elements.magicLinkButton.addEventListener("click", async () => {
  if (!supabase) return;
  const email = elements.authEmail.value.trim();
  if (!email) {
    elements.authMessage.textContent = "Enter your Studio account email first.";
    elements.authEmail.focus();
    return;
  }
  const captchaToken = getCaptchaToken(authCaptcha, elements.authMessage);
  if (captchaToken === null) return;
  elements.magicLinkButton.disabled = true;
  elements.authMessage.textContent = "Sending secure sign-in email…";
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: getAuthRedirectUrl(state.pendingAuthAction),
      captchaToken,
    },
  });
  authCaptcha.reset();
  elements.magicLinkButton.disabled = false;
  elements.authMessage.textContent = error
    ? captchaFailureMessage(error)
    : `Secure sign-in email sent to ${email}. Open the newest link to enter Studio.`;
});

elements.forgotPasswordButton.addEventListener("click", async () => {
  if (!supabase) return;
  const email = elements.authEmail.value.trim();
  if (!email) {
    elements.authMessage.textContent = "Enter your Studio account email first.";
    elements.authEmail.focus();
    return;
  }
  const captchaToken = getCaptchaToken(authCaptcha, elements.authMessage);
  if (captchaToken === null) return;
  elements.forgotPasswordButton.disabled = true;
  elements.authMessage.textContent = "Sending password reset email…";
  const redirectTo = new URL("studio-password-reset.html", getAuthRedirectUrl()).href;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo, captchaToken });
  authCaptcha.reset();
  elements.authMessage.textContent = error
    ? error.message
    : "If that Studio account exists, its password reset email is on the way.";
  elements.forgotPasswordButton.disabled = false;
});

function getAuthRedirectUrl(intent = "") {
  const redirect = new URL("/studio.html", window.location.origin);
  const current = new URLSearchParams(location.search);
  const tab = current.get("tab");
  if (studioTabs.includes(tab)) redirect.searchParams.set("tab", tab);
  if (promoEntry) {
    redirect.searchParams.set("promo", "1");
    for (const key of ["source", "ref", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
      const value = current.get(key);
      if (value && /^[a-z0-9][a-z0-9_ .-]{0,79}$/i.test(value)) redirect.searchParams.set(key, value);
    }
  }
  if (intent === "subscribe") redirect.searchParams.set("intent", "subscribe");
  return redirect.toString();
}

async function createStudioAccount() {
  if (!supabase || signupInFlight) return;
  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;
  if (!email || !password) {
    elements.authMessage.textContent = "Enter an email and password first.";
    return;
  }
  if (password.length < 9 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    elements.authMessage.textContent = "New passwords need at least 9 characters with uppercase, lowercase, a number, and a symbol.";
    return;
  }
  const captchaToken = getCaptchaToken(authCaptcha, elements.authMessage);
  if (captchaToken === null) return;
  signupInFlight = true;
  elements.authMessage.textContent = "Creating account…";
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: getAuthRedirectUrl(state.pendingAuthAction),
        captchaToken,
        ...(promoSignupData ? { data: promoSignupData } : {}),
      },
    });
    if (error) {
      elements.authMessage.textContent = captchaFailureMessage(error);
    } else if (!data.session) {
      state.pendingConfirmationEmail = email;
      writeSessionValue(PENDING_CONFIRMATION_EMAIL_KEY, email);
      elements.resendButton.classList.remove("hidden");
      elements.authMessage.textContent = state.pendingAuthAction === "subscribe"
        ? `Confirmation sent to ${email}. Use the newest email link; checkout will open after you sign in.`
        : `Confirmation sent to ${email}. Open the newest email, then return here to sign in.`;
    } else {
      state.pendingConfirmationEmail = "";
      writeSessionValue(PENDING_CONFIRMATION_EMAIL_KEY, "");
      elements.authMessage.textContent = state.pendingAuthAction === "subscribe"
        ? "Your account is ready. Opening secure checkout…"
        : "Your free Studio account is ready.";
      if (state.pendingAuthAction !== "subscribe") {
        setTimeout(() => { if (elements.authDialog.open) elements.authDialog.close(); }, 650);
      }
    }
  } catch (error) {
    elements.authMessage.textContent = captchaFailureMessage(error) || "We couldn’t create the account. Please try again.";
  } finally {
    signupInFlight = false;
    authCaptcha.reset();
  }
}
elements.signupButton.addEventListener("click", createStudioAccount);

elements.resendButton.addEventListener("click", async () => {
  if (!supabase) return;
  const email = state.pendingConfirmationEmail || elements.authEmail.value.trim();
  if (!email) {
    elements.authMessage.textContent = "Enter the email used to create the account.";
    return;
  }
  const captchaToken = getCaptchaToken(authCaptcha, elements.authMessage);
  if (captchaToken === null) return;
  elements.resendButton.disabled = true;
  elements.authMessage.textContent = "Sending a new confirmation email…";
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: getAuthRedirectUrl(state.pendingAuthAction), captchaToken },
  });
  authCaptcha.reset();
  elements.resendButton.disabled = false;
  elements.authMessage.textContent = error
    ? captchaFailureMessage(error)
    : `A new confirmation email was sent to ${email}. Use the newest link only.`;
});

updateAuthDialogCopy();
if (state.pendingConfirmationEmail) {
  elements.authEmail.value = state.pendingConfirmationEmail;
  elements.resendButton.classList.remove("hidden");
}
if (requestedAuthIntent === "signin" && !state.session) openAuthDialog();
render();



// Additive sprint integration. The existing photo/copy/creative workflow stays in place.
var upgradeAccess = null;
function renderToolAccess() {
  for (const button of document.querySelectorAll('.mode-tabs [data-tab]')) {
    const status = toolAccess(button.dataset.tab, state.access, upgradeAccess);
    button.classList.toggle('allowance-locked', status.locked);
    let note = button.querySelector('.allowance-note');
    if (!note) { note=document.createElement('small'); note.className='allowance-note'; button.append(note); }
    note.textContent=status.note;
    // Keep tab navigation and existing saved output available, even when generation is exhausted.
    if(button.classList.contains('active')) {
      document.getElementById('tool-allowance').hidden=!status.locked;
      document.getElementById('tool-allowance-text').textContent=status.note+' Your existing work is still available to edit and save.';
    }
  }
}
document.getElementById('tool-upgrade').addEventListener('click',()=>openBilling());
await mountPhoneAuth(document.getElementById('phone-login'), {getClient:()=>supabase,getCaptcha:()=>authCaptcha,signupData:promoSignupData,onSuccess:async()=>{
  elements.authDialog.close();
  await refreshSession((await supabase.auth.getSession()).data.session);
}});
await mountPhoneAuth(document.getElementById('billing-phone'), {getClient:()=>supabase,linking:true,onSuccess:async()=>{
  await refreshSession((await supabase.auth.getSession()).data.session);
}});
const install = await mountInstallPrompt({client:supabase,profilePage:true,autoPrompt:!promoEntry});
document.getElementById('studio-install-open').addEventListener('click',()=>{elements.billingDialog.close();install.open();});
$("#studio-promo-save-app").addEventListener("click", () => install.open());
const {createUpgradeController} = await import('./listing-upgrade/controller.mjs?v=release-20261113');
upgradeController = createUpgradeController({panel:document.getElementById('upgrade-panel'),client:supabase,openAuth:()=>openAuthDialog(),onAccess:(access)=>{
  upgradeAccess=access;
  document.getElementById('trial-start').hidden=!state.session || !access || !access.allowed || state.access?.owner || state.access?.paid || !!access.trial_active;
  render();
}});
await upgradeController.setSession(state.session);
document.getElementById('activate-studio-trial').addEventListener('click',async event=>{
  const button=event.currentTarget; button.disabled=true;
  try {
    const {data}=await supabase.auth.getSession();
    const r=await fetch(config.supabaseUrl+'/functions/v1/listing-upgrade',{method:'POST',headers:{apikey:config.supabasePublishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'trial'})});
    const result=await r.json();if(!r.ok)throw Error(result.error||'Could not activate your trial.');
    document.getElementById('trial-start').hidden=true; await refreshAccess();
    window.dispatchEvent(new Event('studio:allowances-refresh'));
  } catch(e) { document.getElementById('trial-start-status').textContent=e.message; }
  finally {button.disabled=false;}
});
const initialTab=new URLSearchParams(location.search).get('tab');
if (studioTabs.includes(initialTab)) document.querySelector('[data-tab="'+initialTab+'"]').click();
if (!state.session && requestedAuthIntent !== "pro") {
  if (requestedAuthIntent === "signup") {
    openAuthDialog("signup");
  } else if (!promoEntry || requestedAuthIntent === "signin" || requestedAuthIntent === "subscribe") {
    openAuthDialog();
  } else if (!readSessionValue(PROMO_SEEN_KEY) && !elements.authDialog.open) {
    openPromoPrompt();
  }
}

function copyDraftKey(){return `studio-monthly-copy:${state.session?.user.id}:${state.clientItemId}`;}
function readCopyDraft(){try{return localStorage.getItem(copyDraftKey());}catch{return null;}}
async function monthlyCopyId(){
 let id=readCopyDraft();if(id)return id;
 id=crypto.randomUUID();
 const r=await fetch(config.supabaseUrl+'/functions/v1/listing-upgrade',{method:'POST',headers:{...generationHeaders(),'Content-Type':'application/json'},body:JSON.stringify({action:'create',id,kind:'free_copy',source:{title:'Studio listing copy'}})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Could not start your copy draft.');
 try{localStorage.setItem(copyDraftKey(),id);}catch{}
 return id;
}
if(new URLSearchParams(location.search).get('intent')==='pro')document.getElementById('pro-waitlist-dialog').showModal();
