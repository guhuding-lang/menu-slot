import {
  CAT_FUR_OPTIONS,
  catCharacter,
  catProfileDescriptor,
  defaultCatProfile,
  normalizeCatProfile,
} from "./sports-cat-ui.js?v=3";

const SUPABASE_URL = "https://jujvzrpqagjxeeafqlyo.supabase.co";
const SUPABASE_KEY = "sb_publishable_eg6Dbh9a46pa14-yPqrFiQ_AQgER7J-";
const SESSION_KEY = "gaba47-supabase-session-v1";
const USER_KEY = "gaba47-user-v2";
const CAT_LOCAL_KEY = "gaba47-cat-profile-v1";
const PAGE_PARAMS = new URLSearchParams(location.search);
const PREVIEW_MODE = PAGE_PARAMS.get("preview") === "1";
const PREVIEW_REPORT = PAGE_PARAMS.get("report");
const GROUP_CODE = "47GYM";
const REPORT_PUBLISH_HOUR = 1;

const app = document.querySelector("#app");
const initialUser = PREVIEW_MODE ? { id: "preview", name: "阿飞不累", avatarPath: null, avatarUrl: null } : readJSON(USER_KEY);
const trainingOptions = [
  ["胸", "barbell"], ["背", "barbell"], ["肩", "barbell"],
  ["腿", "barbell"], ["二头", "barbell"], ["三头", "barbell"],
  ["核心", "person-simple-tai-chi"], ["跑步", "person-simple-run"], ["骑行", "bicycle"],
  ["游泳", "waves"], ["爬坡", "trend-up"], ["爬楼", "stairs"],
  ["椭圆机", "person-simple-run"], ["拉伸", "person-simple-tai-chi"], ["滑冰", "person-simple-ski"],
  ["篮球", "basketball"], ["跳操", "person-arms-spread"], ["攀岩", "person-simple-hike"],
  ["其他", "dots-three"],
];
const diceExercises = ["胸", "背", "臀腿", "肩", "手臂", "核心"];
const navItems = [
  ["home", "动态", "house"], ["ranking", "排行榜", "trophy"],
  ["checkin", "去打卡", "lightning"], ["plaza", "广场", "planet"], ["profile", "我的", "cat"],
];

const emptyCheckinForm = () => ({
  id: null, editing: false, date: localDateKey(), type: "胸", parts: ["胸"], duration: 60,
  photo: null, photoUrl: "", originalPhotoPath: null, removePhoto: false, uploadStatus: "", note: "", submitting: false,
});

const state = {
  user: initialUser,
  service: null, route: "home", checkins: [], profiles: [], catProfiles: [], booting: !PREVIEW_MODE && !initialUser, loading: false,
  connection: PREVIEW_MODE ? "preview" : "idle", identityIssue: null, toast: "", toastTimer: null,
  recoveryError: "", recoverySettings: { open: false, code: "", busy: false, error: "" },
  checkinForm: emptyCheckinForm(),
  profileEditor: { open: false, name: "", avatar: null, avatarUrl: "", removeAvatar: false, status: "", saving: false },
  deleteConfirm: false,
  reportModal: null,
  profilePosterOpen: false,
  memberModal: null,
  showAllMembers: false,
  catEditor: { open: false, draft: null, saving: false, status: "" },
  rankingPeriod: "week",
  profileCalendarMode: "month",
  tools: { diceIndex: null, diceRolling: false, focus: null },
};

function readJSON(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Restricted WebViews may block persistent storage. */ } }
let memorySession = null;
function isUUID(value) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "")); }
function escapeHTML(value = "") { return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;"); }
function icon(name, extra = "") { return `<i class="ph ph-${name} ${extra}" aria-hidden="true"></i>`; }
function initials(name = "47") { return [...String(name).trim()].slice(0, 1).join("") || "47"; }
function cleanDisplayName(name = "") {
  const value = String(name);
  const normalized = typeof value.normalize === "function" ? value.normalize("NFKC") : value;
  return normalized.trim().replace(/\s+/g, " ");
}
function displayNameKey(name = "") { return cleanDisplayName(name).toLocaleLowerCase("zh-CN"); }
function localDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function displayDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" }).format(date);
}
function parseMinutes(item) { return Number(item.duration || item.duration_minutes || (item.details?.match(/(\d+)\s*分钟/) || [])[1] || 0); }
function parseParts(item) {
  if (Array.isArray(item.parts)) return item.parts;
  if (Array.isArray(item.body_parts)) return item.body_parts;
  const detail = String(item.details || "").split("·")[0].trim();
  if (!detail || detail === item.type) return [];
  return detail.split("+").map((part) => part.trim()).filter(Boolean);
}
function trainingTypeFor(parts = []) {
  const selections = [...new Set(parts.filter(Boolean))];
  const strengthParts = new Set(["胸", "背", "肩", "腿", "二头", "三头", "核心"]);
  if (selections.length && selections.every((part) => strengthParts.has(part))) return "力量";
  if (selections.length === 1 && trainingOptions.some(([label]) => label === selections[0])) return selections[0];
  return "其他";
}
function storageTrainingTypeFor(parts = []) {
  const type = trainingTypeFor(parts);
  return new Set(["力量", "跑步", "骑行", "游泳", "拉伸", "其他"]).has(type) ? type : "其他";
}
function displayTrainingType(item = {}) {
  const selections = parseParts(item);
  return selections.length ? trainingTypeFor(selections) : (item.type || "训练");
}
function activitySummary(item) {
  const selections = parseParts(item);
  const label = selections.length ? selections.join(" + ") : (item.type || "训练");
  return `${label} · ${parseMinutes(item)}分钟`;
}
function relativeTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.floor(Math.max(0, Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}天前` : displayDate(date);
}
function avatarMarkup(entity, className = "avatar") {
  const name = entity?.display_name || entity?.name || "47";
  const id = entity?.userId || entity?.user_id || entity?.id || entity;
  return `<span class="${className} cat-avatar">${catCharacter(catProfileFor(id), { label: `${name}的运动猫头像` })}</span>`;
}

async function parseResponse(response) {
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    let parsed = null;
    try { parsed = JSON.parse(text); message = parsed?.message || parsed?.error_description || parsed?.hint || text; } catch {}
    const error = new Error(message || `请求失败：${response.status}`);
    error.status = response.status;
    error.code = parsed?.code || "";
    error.details = parsed?.details || "";
    throw error;
  }
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

async function getSession({ forceRefresh = false, allowNewSession = true } = {}) {
  let session = readJSON(SESSION_KEY) || memorySession;
  if (!forceRefresh && session?.access_token && (!session.expires_at || session.expires_at > Date.now() / 1000 + 60)) return session;
  if (session?.refresh_token) {
    try {
      const refreshed = await parseResponse(await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: session.refresh_token }),
      }));
      const nextSession = refreshed.session || refreshed;
      if (!nextSession?.access_token) throw new Error("会话刷新没有返回访问凭证");
      if (session.user?.id && nextSession.user?.id && session.user.id !== nextSession.user.id) {
        const identityError = new Error("刷新后的用户身份发生变化");
        identityError.code = "IDENTITY_CHANGED";
        throw identityError;
      }
      session = nextSession;
      memorySession = session;
      writeJSON(SESSION_KEY, session);
      return session;
    } catch (error) {
      // Preserve the old stored identity when the network or server is temporarily unavailable.
      if (!allowNewSession || ![400,401,403].includes(error.status) || error.code === "IDENTITY_CHANGED") {
        error.code ||= "SESSION_REFRESH_FAILED";
        throw error;
      }
      console.warn("旧会话已失效，需要恢复身份");
    }
  }
  if (!allowNewSession) {
    const error = new Error("当前登录会话已经失效");
    error.code = "SESSION_REFRESH_FAILED";
    throw error;
  }
  const created = await parseResponse(await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ data: {} }),
  }));
  session = created.session || created;
  if (!session?.access_token) throw new Error("匿名登录失败，请稍后重试");
  memorySession = session;
  writeJSON(SESSION_KEY, session);
  return session;
}

async function createService() {
  let session = await getSession();
  const authUserId = session.user?.id;
  if (!authUserId) throw new Error("没有取得用户身份");
  const request = (path, { method = "GET", headers = {}, body } = {}) => fetch(`${SUPABASE_URL}${path}`, {
    method, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}`, ...headers }, body,
  });
  const api = async (path, options = {}) => {
    try {
      return await parseResponse(await request(path, options));
    } catch (error) {
      const expired = error.status === 401 || /jwt.*expired|invalid jwt|token.*expired/i.test(`${error.code || ""} ${error.message || ""}`);
      if (!expired) throw error;
      const refreshed = await getSession({ forceRefresh: true, allowNewSession: false });
      if (refreshed.user?.id !== authUserId) {
        const identityError = new Error("登录身份已发生变化");
        identityError.code = "IDENTITY_CHANGED";
        throw identityError;
      }
      session = refreshed;
      return parseResponse(await request(path, options));
    }
  };
  const rpc = (name, args = {}) => api(`/rest/v1/rpc/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const userId = await rpc("gaba47_current_profile_id");
  if (!isUUID(userId)) throw new Error("未能确认云端身份");
  const encodePath = (value) => value.split("/").map(encodeURIComponent).join("/");
  const signedCache = new Map();
  let supportsAvatar = true;
  let supportsCats = true;

  const signPath = async (path) => {
    if (!path) return null;
    if (signedCache.has(path)) return signedCache.get(path);
    try {
      const signed = await api(`/storage/v1/object/sign/checkin-photos/${encodePath(path)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }),
      });
      const signedPath = signed?.signedURL || signed?.signedUrl;
      const url = signedPath?.startsWith("http") ? signedPath : (signedPath ? `${SUPABASE_URL}/storage/v1${signedPath}` : null);
      signedCache.set(path, url);
      return url;
    } catch { return null; }
  };
  const deleteObject = async (path) => {
    if (!path) return;
    await api(`/storage/v1/object/checkin-photos/${encodePath(path)}`, { method: "DELETE" });
    signedCache.delete(path);
  };
  const uploadObject = async (file, prefix) => {
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type] || "webp";
    const nonce = crypto.randomUUID?.() || Math.random().toString(36).slice(2);
    const path = `${userId}/${prefix}-${Date.now()}-${nonce}.${extension}`;
    await api(`/storage/v1/object/checkin-photos/${encodePath(path)}`, {
      method: "POST", headers: { "Content-Type": file.type || "image/webp", "x-upsert": "false" }, body: file,
    });
    return path;
  };
  const fetchProfiles = async () => {
    try { return await api("/rest/v1/profiles?select=id,display_name,avatar_url,created_at&order=created_at.asc"); }
    catch (error) {
      if (!/avatar_url/i.test(error.message)) throw error;
      supportsAvatar = false;
      return api("/rest/v1/profiles?select=id,display_name,created_at&order=created_at.asc");
    }
  };
  const fetchCheckins = async () => {
    const rows = [];
    const pageSize = 1000;
    for (let offset = 0; offset < 50000; offset += pageSize) {
      const page = await api(`/rest/v1/checkins_feed?select=*&order=created_at.desc&limit=${pageSize}&offset=${offset}`);
      rows.push(...(page || []));
      if (!page || page.length < pageSize) break;
    }
    return rows;
  };
  const fetchCatProfiles = async () => {
    try {
      return await api("/rest/v1/cat_profiles?select=user_id,fur_type,headwear,outfit,accessory,selected_title,unlocked_items,unlocked_achievements,updated_at");
    } catch (error) {
      if (!/cat_profiles|schema cache|42P01|PGRST205/i.test(`${error.code || ""} ${error.message || ""}`)) throw error;
      supportsCats = false;
      return [];
    }
  };

  return {
    userId,
    async recoverIdentity(code) { return rpc("gaba47_recover_identity", { recovery_code: code }); },
    async issueRecoveryCode() { return rpc("gaba47_issue_recovery_code"); },
    async hasDisplayName(name) { return (await fetchProfiles()).some((profile) => displayNameKey(profile.display_name) === displayNameKey(name)); },
    get supportsAvatar() { return supportsAvatar; },
    get supportsCats() { return supportsCats; },
    async getOwnProfile() {
      let rows;
      try { rows = await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,display_name,avatar_url,created_at&limit=1`); }
      catch (error) {
        if (!/avatar_url/i.test(error.message)) throw error;
        supportsAvatar = false;
        rows = await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,display_name,created_at&limit=1`);
      }
      const profile = rows?.[0] || null;
      if (profile?.avatar_url) profile.avatar_url_signed = await signPath(profile.avatar_url);
      return profile;
    },
    async ensureProfile(displayName) {
      await api("/rest/v1/profiles?on_conflict=id", {
        method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ id: userId, display_name: displayName, group_code: GROUP_CODE }),
      });
    },
    async listData() {
      const [data, rawProfiles, rawCatProfiles] = await Promise.all([
        fetchCheckins(), fetchProfiles(), fetchCatProfiles(),
      ]);
      const profiles = await Promise.all((rawProfiles || []).map(async (profile) => ({ ...profile, avatar_url_signed: await signPath(profile.avatar_url) })));
      const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
      const checkins = await Promise.all((data || []).map(async (item, index) => {
        const profile = profileMap.get(item.user_id);
        return {
          id: item.id, userId: item.user_id, name: item.display_name, avatarUrl: profile?.avatar_url_signed || null,
          createdAt: item.created_at, type: item.training_type, details: item.details, parts: item.body_parts || undefined,
          duration: item.duration_minutes || undefined, note: item.note, photoPath: item.photo_url, photo: index < 20 ? await signPath(item.photo_url) : null,
          likes: Number(item.likes_count || 0), liked: Boolean(item.liked_by_me),
        };
      }));
      const catProfiles = (rawCatProfiles || []).map((profile) => normalizeCatProfile(profile, profile.user_id));
      return { checkins, profiles, catProfiles };
    },
    async createCheckin(input) {
      let photoPath = null;
      try {
        if (input.photo) photoPath = await uploadObject(input.photo, "checkin");
        await api("/rest/v1/checkins", {
          method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ user_id: userId, training_type: storageTrainingTypeFor(input.parts), body_parts: input.parts, duration_minutes: input.duration, note: input.note, photo_url: photoPath, created_at: input.createdAt }),
        });
      } catch (error) {
        if (photoPath) await deleteObject(photoPath).catch(() => {});
        throw error;
      }
    },
    async updateCheckin(input) {
      const previousPhotoPath = input.originalPhotoPath || null;
      let photoPath = previousPhotoPath;
      let uploadedPhotoPath = null;
      if (input.photo) {
        uploadedPhotoPath = await uploadObject(input.photo, "checkin");
        photoPath = uploadedPhotoPath;
      } else if (input.removePhoto) {
        photoPath = null;
      }
      try {
        await api(`/rest/v1/checkins?id=eq.${encodeURIComponent(input.id)}&user_id=eq.${encodeURIComponent(userId)}`, {
          method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ training_type: storageTrainingTypeFor(input.parts), body_parts: input.parts, duration_minutes: input.duration, note: input.note, photo_url: photoPath, created_at: input.createdAt }),
        });
      } catch (error) {
        if (uploadedPhotoPath) await deleteObject(uploadedPhotoPath).catch(() => {});
        throw error;
      }
      if (previousPhotoPath && previousPhotoPath !== photoPath) await deleteObject(previousPhotoPath).catch(() => {});
    },
    async deleteCheckin(input) {
      await api(`/rest/v1/checkins?id=eq.${encodeURIComponent(input.id)}&user_id=eq.${encodeURIComponent(userId)}`, { method: "DELETE" });
      if (input.originalPhotoPath) await deleteObject(input.originalPhotoPath).catch(() => {});
    },
    async updateProfile(input) {
      const previousPath = input.currentAvatarPath || null;
      let avatarPath = previousPath;
      let uploadedPath = null;
      if ((input.avatar || input.removeAvatar) && !supportsAvatar) throw new Error("请先运行数据库升级脚本，再修改头像");
      if (input.avatar) {
        uploadedPath = await uploadObject(input.avatar, "avatar");
        avatarPath = uploadedPath;
      } else if (input.removeAvatar) avatarPath = null;
      const payload = { display_name: input.name };
      if (supportsAvatar) payload.avatar_url = avatarPath;
      try {
        await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
          method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(payload),
        });
      } catch (error) {
        if (uploadedPath) await deleteObject(uploadedPath).catch(() => {});
        throw error;
      }
      if (previousPath && previousPath !== avatarPath) await deleteObject(previousPath).catch(() => {});
      return { avatarPath, avatarUrl: avatarPath ? await signPath(avatarPath) : null };
    },
    async saveCatProfile(input) {
      if (!supportsCats) return { synced: false };
      const profile = normalizeCatProfile(input, userId);
      await api("/rest/v1/cat_profiles?on_conflict=user_id", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: userId,
          // 旧表的 fur_type 仍受星座值约束；真实运动猫选择保存在 unlocked_items。
          fur_type: "aries",
          headwear: profile.headwear,
          outfit: "zodiac",
          accessory: profile.accessory,
          selected_title: profile.selectedTitle,
          unlocked_items: profile.unlockedItems,
          unlocked_achievements: profile.unlockedAchievements,
          updated_at: new Date().toISOString(),
        }),
      });
      return { synced: true };
    },
    async toggleLike(id) {
      await api("/rest/v1/rpc/toggle_checkin_like", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target_checkin: id }) });
    },
  };
}

async function compressImage(file, maxBytes = 500 * 1024) {
  if (!file.type.startsWith("image/")) throw new Error("请选择图片文件");
  let source;
  let sourceUrl = "";
  try {
    if ("createImageBitmap" in window) source = await createImageBitmap(file);
  } catch (error) { console.warn("系统图片解码不可用，改用兼容模式", error); }
  if (!source) {
    sourceUrl = URL.createObjectURL(file);
    source = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("这张图片无法读取，请换一张再试"));
      image.src = sourceUrl;
    });
  }
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const scale = Math.min(1, 1400 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("当前浏览器无法处理图片，请换一张再试");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  const toBlob = (quality) => new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("图片压缩失败")), "image/webp", quality));
  let quality = 0.82;
  let blob = await toBlob(quality);
  while (blob.size > maxBytes && quality > 0.42) { quality -= 0.08; blob = await toBlob(quality); }
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, { type: "image/webp", lastModified: Date.now() });
}

function previewData() {
  const now = new Date();
  const ago = (hours) => new Date(now.getTime() - hours * 3600000).toISOString();
  const [plazaYear, plazaMonth, plazaDay] = plazaDayKey(now).split("-").map(Number);
  const plazaTodayAt = (hour, minute = 0) => new Date(plazaYear, plazaMonth - 1, plazaDay, hour, minute).toISOString();
  const dayAgo = (days, hour = 18) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour).toISOString();
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const previousWeek = (day, hour = 18) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() - 7 + day, hour).toISOString();
  const previousMonth = (day, hour = 18) => new Date(now.getFullYear(), now.getMonth() - 1, day, hour).toISOString();
  state.profiles = [
    { id: "preview", display_name: "阿飞不累", avatar_url_signed: null, created_at: ago(720) },
    { id: "friend-1", display_name: "朱紫瑶（见过张杰版）", avatar_url_signed: null, created_at: ago(700) },
    { id: "friend-2", display_name: "老周", avatar_url_signed: null, created_at: ago(600) },
    { id: "friend-3", display_name: "青鱼", avatar_url_signed: null, created_at: ago(48) },
    { id: "friend-4", display_name: "蛙蛙", avatar_url_signed: null, created_at: ago(1800) },
    { id: "friend-5", display_name: "故梦", avatar_url_signed: null, created_at: ago(2400) },
    { id: "friend-6", display_name: "天蝎-1", avatar_url_signed: null, created_at: ago(3000) },
    { id: "friend-7", display_name: "小鹿同学", avatar_url_signed: null, created_at: ago(36) },
    { id: "friend-8", display_name: "源氏的小钢刀", avatar_url_signed: null, created_at: ago(3600) },
    { id: "friend-9", display_name: "申懒腰", avatar_url_signed: null, created_at: ago(5000) },
    { id: "friend-10", display_name: "柚子", avatar_url_signed: null, created_at: ago(20) },
    { id: "friend-11", display_name: "Luna", avatar_url_signed: null, created_at: ago(4600) },
    { id: "friend-12", display_name: "阿豪", avatar_url_signed: null, created_at: ago(5600) },
    { id: "friend-15", display_name: "白日梦", avatar_url_signed: null, created_at: ago(2600) },
  ];
  state.checkins = [
    { id: "p16", userId: "friend-11", name: "Luna", createdAt: plazaTodayAt(14, 40), type: "游泳", details: "游泳 · 40分钟", parts: ["游泳"], duration: 40, note: "泳池打卡。", likes: 3, liked: false, photo: null, photoPath: null },
    { id: "p17", userId: "friend-6", name: "天蝎-1", createdAt: plazaTodayAt(15, 5), type: "力量", details: "核心 · 35分钟", parts: ["核心"], duration: 35, note: "消失一阵，重新开机。", likes: 7, liked: false, photo: null, photoPath: null },
    { id: "p18", userId: "friend-6", name: "天蝎-1", createdAt: ago(24 * 20 + 2), type: "跑步", details: "跑步 · 30分钟", parts: ["跑步"], duration: 30, note: "", likes: 1, liked: false, photo: null, photoPath: null },
    { id: "p1", userId: "friend-1", name: "朱紫瑶（见过张杰版）", createdAt: plazaTodayAt(14, 5), type: "其他", details: "背 + 二头 + 核心 · 48分钟", parts: ["背", "二头", "核心"], duration: 48, note: "今天状态不错。", likes: 3, liked: false, photo: null, photoPath: null },
    { id: "p11", userId: "preview", name: "阿飞不累", createdAt: plazaTodayAt(23, 18), type: "其他", details: "胸 + 跑步 · 62分钟", parts: ["胸", "跑步"], duration: 62, note: "力量和有氧都完成了。", likes: 4, liked: true, photo: null, photoPath: null },
    { id: "p12", userId: "friend-2", name: "老周", createdAt: plazaTodayAt(12, 5), type: "爬楼", details: "爬楼 · 85分钟", parts: ["爬楼"], duration: 85, note: "一步一步往上。", likes: 6, liked: false, photo: null, photoPath: null },
    { id: "p13", userId: "friend-3", name: "青鱼", createdAt: plazaTodayAt(13, 10), type: "跑步", details: "跑步 · 95分钟", parts: ["跑步"], duration: 95, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p14", userId: "friend-8", name: "源氏的小钢刀", createdAt: plazaTodayAt(14, 15), type: "力量", details: "腿 · 70分钟", parts: ["腿"], duration: 70, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p15", userId: "friend-12", name: "阿豪", createdAt: plazaTodayAt(15, 20), type: "滑冰", details: "滑冰 · 45分钟", parts: ["滑冰"], duration: 45, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p19", userId: "friend-7", name: "小鹿同学", createdAt: plazaTodayAt(6, 20), type: "力量", details: "肩 · 42分钟", parts: ["肩"], duration: 42, note: "太阳还没站岗，我先练完。", likes: 3, liked: false, photo: null, photoPath: null },
    { id: "p20", userId: "friend-4", name: "蛙蛙", createdAt: plazaTodayAt(10, 10), type: "力量", details: "胸 · 50分钟", parts: ["胸"], duration: 50, note: "第三天，继续烧。", likes: 5, liked: false, photo: null, photoPath: null },
    { id: "p21", userId: "friend-4", name: "蛙蛙", createdAt: dayAgo(1), type: "力量", details: "背 · 45分钟", parts: ["背"], duration: 45, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p22", userId: "friend-4", name: "蛙蛙", createdAt: dayAgo(2), type: "力量", details: "肩 · 38分钟", parts: ["肩"], duration: 38, note: "", likes: 1, liked: false, photo: null, photoPath: null },
    { id: "p23", userId: "friend-5", name: "故梦", createdAt: plazaTodayAt(9, 35), type: "力量", details: "胸 · 35分钟", parts: ["胸"], duration: 35, note: "还能再来一组。", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p2", userId: "preview", name: "阿飞不累", createdAt: previousWeek(6, 20), type: "跑步", details: "跑步 · 36分钟", parts: [], duration: 36, note: "慢慢跑，也算到场。", likes: 5, liked: true, photo: null, photoPath: null },
    { id: "p3", userId: "preview", name: "阿飞不累", createdAt: previousWeek(4), type: "力量", details: "胸 + 三头 · 60分钟", parts: ["胸", "三头"], duration: 60, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p4", userId: "friend-7", name: "小鹿同学", createdAt: previousWeek(3), type: "力量", details: "臀腿 · 55分钟", parts: ["腿"], duration: 55, note: "", likes: 4, liked: false, photo: null, photoPath: null },
    { id: "p5", userId: "friend-2", name: "老周", createdAt: previousWeek(2), type: "骑行", details: "骑行 · 72分钟", parts: [], duration: 72, note: "风有点大，还是骑完了。", likes: 6, liked: false, photo: null, photoPath: null },
    { id: "p6", userId: "preview", name: "阿飞不累", createdAt: previousWeek(1), type: "力量", details: "背 + 二头 · 50分钟", parts: ["背", "二头"], duration: 50, note: "", likes: 3, liked: true, photo: null, photoPath: null },
    { id: "p7", userId: "preview", name: "阿飞不累", createdAt: previousMonth(23), type: "跑步", details: "跑步 · 45分钟", parts: [], duration: 45, note: "", likes: 2, liked: false, photo: null, photoPath: null },
    { id: "p8", userId: "friend-7", name: "小鹿同学", createdAt: previousMonth(18), type: "力量", details: "核心 · 40分钟", parts: ["核心"], duration: 40, note: "", likes: 1, liked: false, photo: null, photoPath: null },
    { id: "p9", userId: "friend-2", name: "老周", createdAt: previousMonth(12), type: "游泳", details: "游泳 · 65分钟", parts: [], duration: 65, note: "", likes: 5, liked: false, photo: null, photoPath: null },
    { id: "p10", userId: "preview", name: "阿飞不累", createdAt: previousMonth(5), type: "力量", details: "肩 + 核心 · 58分钟", parts: ["肩", "核心"], duration: 58, note: "", likes: 4, liked: true, photo: null, photoPath: null },
  ];
  state.catProfiles = [
    { ...defaultCatProfile("preview"), furType: "leo" },
    { ...defaultCatProfile("friend-3"), furType: "libra", selectedTitle: "还活着" },
    { ...defaultCatProfile("friend-12"), furType: "scorpio" },
  ];
  state.service = {
    userId: "preview", toggleLike: async () => {}, supportsCats: true,
    updateProfile: async (input) => ({ avatarPath: input.currentAvatarPath, avatarUrl: state.user.avatarUrl }),
    createCheckin: async () => {}, updateCheckin: async () => {}, deleteCheckin: async () => {}, saveCatProfile: async () => ({ synced: true }),
  };
}

function memberStats() {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const map = new Map();
  const ensureMember = ({ id = "", name = "", avatarUrl = null, createdAt = null } = {}) => {
    const displayName = cleanDisplayName(name) || "47";
    const nameKey = displayNameKey(displayName) || `id:${id}`;
    if (!map.has(nameKey)) {
      map.set(nameKey, { id: id || nameKey, name: displayName, nameKey, profileIds: new Set(), avatarUrl, createdAt, weeklyCount: 0, weeklyMinutes: 0, monthlyCount: 0, monthlyMinutes: 0, yearlyCount: 0, yearlyMinutes: 0, totalCount: 0, totalMinutes: 0, streak: 0, dates: new Set() });
    }
    const member = map.get(nameKey);
    if (id) member.profileIds.add(id);
    if (id === state.user?.id) {
      member.id = id;
      member.name = cleanDisplayName(state.user?.name) || displayName;
      if (avatarUrl) member.avatarUrl = avatarUrl;
    } else if (!member.avatarUrl && avatarUrl) member.avatarUrl = avatarUrl;
    if (createdAt && (!member.createdAt || new Date(createdAt) < new Date(member.createdAt))) member.createdAt = createdAt;
    return member;
  };
  for (const profile of state.profiles) {
    ensureMember({ id: profile.id, name: profile.display_name, avatarUrl: profile.avatar_url_signed || null, createdAt: profile.created_at });
  }
  for (const item of state.checkins) {
    const member = ensureMember({ id: item.userId, name: item.name, avatarUrl: item.avatarUrl });
    const created = new Date(item.createdAt);
    const minutes = parseMinutes(item);
    if (!Number.isNaN(created.getTime())) {
      if (created >= weekStart) { member.weeklyCount += 1; member.weeklyMinutes += minutes; }
      if (created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth()) {
        member.monthlyCount += 1;
        member.monthlyMinutes += minutes;
      }
      if (created.getFullYear() === now.getFullYear()) {
        member.yearlyCount += 1;
        member.yearlyMinutes += minutes;
      }
      member.dates.add(localDateKey(created));
    }
    member.totalCount += 1;
    member.totalMinutes += minutes;
  }
  for (const member of map.values()) {
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!member.dates.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (member.dates.has(localDateKey(cursor))) { member.streak += 1; cursor.setDate(cursor.getDate() - 1); }
  }
  return [...map.values()].sort((a, b) => b.weeklyMinutes - a.weeklyMinutes || b.weeklyCount - a.weeklyCount || a.name.localeCompare(b.name, "zh-CN"));
}

function isCurrentMember(member) {
  if (!member || !state.user) return false;
  return member.profileIds?.has(state.user.id) || member.nameKey === displayNameKey(state.user.name);
}
function currentMember(members = memberStats()) { return members.find(isCurrentMember) || null; }

function memberRows(member) {
  if (!member) return [];
  return state.checkins.filter((item) => member.profileIds?.has(item.userId) || displayNameKey(item.name) === member.nameKey);
}
function memberFirstCheckin(rows = []) {
  const first = rows
    .map((item) => new Date(item.createdAt))
    .filter((date) => !Number.isNaN(date.getTime()))
    .sort((a, b) => a - b)[0];
  if (!first) return "暂无打卡";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(first);
}
function memberFavoriteTraining(rows = []) {
  const counts = new Map();
  for (const row of rows) {
    const parts = parseParts(row).filter(Boolean);
    const selections = parts.length ? parts : [row.type].filter(Boolean);
    for (const item of new Set(selections)) counts.set(item, (counts.get(item) || 0) + 1);
  }
  const favorite = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))[0];
  return favorite ? `${favorite[0]} · ${favorite[1]}次` : "暂无记录";
}
function stableIndex(value, length) {
  let hash = 0;
  for (const character of String(value || "47")) hash = ((hash << 5) - hash + character.codePointAt(0)) | 0;
  return Math.abs(hash) % Math.max(1, length);
}
function plazaDayKey(value = new Date()) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  date.setHours(date.getHours() - 1);
  return localDateKey(date);
}
function currentResurrection(allRows = [], todayRows = []) {
  if (!todayRows.length) return false;
  const currentKey = plazaDayKey();
  const previousKeys = [...new Set(allRows
    .map((item) => plazaDayKey(item.createdAt))
    .filter((key) => key && key < currentKey))]
    .sort();
  const previousKey = previousKeys[previousKeys.length - 1];
  if (!previousKey) return false;
  const currentDate = new Date(`${currentKey}T12:00:00`);
  const previousDate = new Date(`${previousKey}T12:00:00`);
  return (currentDate - previousDate) / 86400000 >= 14;
}
function trainingAftereffect(rows = [], minutes = 0, text = "", { resurrected = false, streak = 0 } = {}) {
  if (!rows.length) return null;
  if (resurrected) return { key: "resurrection", icon: "sparkle", label: "诈尸成功：休眠14天后突然从土里打卡" };
  if (minutes >= 90) return { key: "shutdown", icon: "ghost", label: "练到关机：身体已躺平，灵魂还在赶路" };
  if (/腿|臀|爬楼|爬坡/.test(text)) return { key: "wheelchair", icon: "wheelchair", label: "腿部离线：今日移动工具临时切换为轮椅" };
  if (/游泳/.test(text)) return { key: "wet", icon: "waves", label: "落汤猫：泳池已签收，正在广场滴水" };
  const overloaded = rows.some((row) => {
    const selections = parseParts(row);
    return new Set(selections.length ? selections : [row.type].filter(Boolean)).size >= 3;
  });
  if (overloaded) return { key: "overload", icon: "warning", label: "系统过载：一次练太多，脑内任务栏已经爆红" };
  const hours = rows.map((row) => new Date(row.createdAt).getHours()).filter(Number.isFinite);
  if (hours.some((hour) => hour >= 23)) return { key: "night", icon: "moon-stars", label: "夜猫子上线：深夜训练，黑眼圈获得强化" };
  if (hours.some((hour) => hour < 8)) return { key: "early", icon: "sun-horizon", label: "早八战士：太阳还没站岗，猫已经练完" };
  if (/跑步|骑行|滑冰|篮球|跳操|椭圆机/.test(text)) return { key: "cardio", icon: "wind", label: "有氧暴走：速度太快，尾巴后面开始冒烟" };
  if (streak >= 3) return { key: "streak", icon: "fire", label: "连续燃烧：坚持训练，猫咪已经烧起来了" };
  return { key: "charged", icon: "lightning", label: "满电猫：今天已经出动，还想再来一组" };
}
function idleAftereffect(member) {
  return [
    { key: "idle-phone", icon: "device-mobile", label: "围观中：正在刷手机研究别人为什么这么自律" },
    { key: "idle-sleep", icon: "bed", label: "围观中：训练计划已盖好被子" },
    { key: "idle-daze", icon: "butterfly", label: "围观中：身体在广场，灵魂正在发呆" },
  ][stableIndex(member?.id, 3)];
}
function catProfileFor(memberOrId) {
  const id = typeof memberOrId === "string" ? memberOrId : (memberOrId?.profileIds?.has(state.user?.id) ? state.user.id : memberOrId?.id);
  const stored = state.catProfiles.find((profile) => profile.userId === id);
  return normalizeCatProfile(stored || defaultCatProfile(id || "47"), id || "47");
}
function replaceCatProfile(profile) {
  const normalized = normalizeCatProfile(profile, profile.userId);
  state.catProfiles = [...state.catProfiles.filter((item) => item.userId !== normalized.userId), normalized];
  return normalized;
}
function isNewMember(member) {
  if (!member?.createdAt) return false;
  const joined = new Date(member.createdAt);
  return !Number.isNaN(joined.getTime()) && Date.now() - joined.getTime() <= 3 * 86400000;
}
function memberTodayState(member) {
  const allRows = memberRows(member);
  const rows = allRows.filter((item) => plazaDayKey(item.createdAt) === plazaDayKey());
  const minutes = rows.reduce((sum, item) => sum + parseMinutes(item), 0);
  const parts = rows.flatMap(parseParts);
  const text = `${parts.join(" ")} ${rows.map((item) => item.type).join(" ")}`;
  const trained = rows.length > 0;
  const effect = trained
    ? trainingAftereffect(rows, minutes, text, { resurrected: currentResurrection(allRows, rows), streak: member?.streak || 0 })
    : idleAftereffect(member);
  let action = trained
    ? (/跑步|爬坡|爬楼|椭圆机|骑行|滑冰|篮球|跳操/.test(text) ? "run" : /拉伸|瑜伽/.test(text) ? "stretch" : /游泳/.test(text) ? "water" : "strength")
    : ["sit", "phone", "water"][stableIndex(member?.id, 3)];
  if (minutes >= 90) action = "rest";
  const kind = isNewMember(member) ? "new" : trained ? "trained" : "watching";
  return {
    kind,
    label: kind === "new" ? "新成员" : kind === "trained" ? "已打卡" : "围观中",
    action,
    effect,
    rows,
    minutes,
    message: effect.label,
  };
}
function hasResurrection(rows) {
  const dates = [...new Set(rows.map((item) => localDateKey(item.createdAt)).filter(Boolean))].sort();
  return dates.some((date, index) => index > 0 && (new Date(date) - new Date(dates[index - 1])) / 86400000 >= 14);
}
function progressFor(member) {
  const rows = memberRows(member);
  const now = Date.now();
  const late = rows.filter((item) => new Date(item.createdAt).getHours() >= 23).length;
  const early = rows.filter((item) => new Date(item.createdAt).getHours() < 8).length;
  const legs = rows.filter((item) => /腿|臀/.test(`${parseParts(item).join(" ")} ${item.type || ""}`)).length;
  const recent30 = rows.filter((item) => now - new Date(item.createdAt).getTime() <= 30 * 86400000).length;
  const memberAge = member?.createdAt ? (now - new Date(member.createdAt).getTime()) / 86400000 : 0;
  const resurrection = hasResurrection(rows);
  return { rows, late, early, legs, recent30, memberAge, resurrection };
}
const CAT_TITLES = [
  { id: "alive", label: "还活着", rule: "连续训练 7 天", test: (member) => member.streak >= 7 },
  { id: "regular", label: "健身房钉子户", rule: "累计打卡 50 次", test: (member) => member.totalCount >= 50 },
  { id: "night", label: "夜猫子", rule: "23:00 后完成 10 次打卡", test: (_, p) => p.late >= 10 },
  { id: "early", label: "早八战士", rule: "08:00 前完成 10 次打卡", test: (_, p) => p.early >= 10 },
  { id: "legs", label: "腿软猫", rule: "完成 10 次腿部训练", test: (_, p) => p.legs >= 10 },
  { id: "revive", label: "诈尸成功", rule: "停练 14 天后重新出动", test: (_, p) => p.resurrection },
  { id: "charity", label: "办卡慈善家", rule: "加入满 30 天且近 30 天打卡不超过 2 次", test: (_, p) => p.memberAge >= 30 && p.recent30 <= 2 },
];
const CAT_ACHIEVEMENTS = [
  { id: "first", label: "第一次出动", icon: "lightning", rule: "完成第一次打卡", test: (member) => member.totalCount >= 1 },
  { id: "streak3", label: "连续3天", icon: "fire", rule: "连续训练 3 天", test: (member) => member.streak >= 3 },
  { id: "streak7", label: "连续7天", icon: "calendar-check", rule: "连续训练 7 天", test: (member) => member.streak >= 7 },
  { id: "hours10", label: "累计10小时", icon: "clock", rule: "累计训练 10 小时", test: (member) => member.totalMinutes >= 600 },
  { id: "hours50", label: "累计50小时", icon: "trophy", rule: "累计训练 50 小时", test: (member) => member.totalMinutes >= 3000 },
  { id: "early", label: "晨练达人", icon: "sun-horizon", rule: "08:00 前完成 10 次打卡", test: (_, p) => p.early >= 10 },
  { id: "night", label: "夜猫子", icon: "moon-stars", rule: "23:00 后完成 10 次打卡", test: (_, p) => p.late >= 10 },
  { id: "revive", label: "诈尸成功", icon: "heartbeat", rule: "停练 14 天后重新出动", test: (_, p) => p.resurrection },
];
function unlockedFor(member) {
  const progress = progressFor(member);
  return {
    titles: CAT_TITLES.filter((item) => item.test(member, progress)),
    achievements: CAT_ACHIEVEMENTS.filter((item) => item.test(member, progress)),
  };
}
function selectedTitleFor(member, profile = catProfileFor(member)) {
  const unlocked = unlockedFor(member).titles;
  return unlocked.some((item) => item.label === profile.selectedTitle) ? profile.selectedTitle : "";
}
function recentDateOptions() {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - index);
    return { key: localDateKey(date), day: index === 0 ? "今天" : ["日", "一", "二", "三", "四", "五", "六"][date.getDay()], label: `${date.getMonth() + 1}/${date.getDate()}` };
  });
}

function header(title = "") {
  return "";
}
function nav() {
  return `<nav class="bottom-nav" aria-label="主导航">${navItems.map(([route, label, iconName]) => {
    const active = state.route === route || (state.route === "tools" && route === "plaza");
    return route === "checkin"
      ? `<button class="nav-primary" data-route="${route}" aria-label="${label}"><span class="primary-paw" aria-hidden="true">${icon("paw-print", "primary-paw-shape")}<span class="primary-circle">${icon(iconName)}<strong>${label}</strong></span></span></button>`
      : `<button class="nav-item ${active ? "is-active" : ""}" data-route="${route}" ${active ? 'aria-current="page"' : ""}>${icon(iconName)}<span>${label}</span>${active ? icon("paw-print", "nav-active-paw") : ""}</button>`;
  }).join("")}</nav>`;
}
function connectionNotice() {
  if (state.connection !== "error") return "";
  return `<div class="notice-card">${icon("warning-circle")}<div><strong>暂时没有连上数据</strong><p>不会显示虚拟记录，检查网络后重试。</p></div><button data-action="retry">重试</button></div>`;
}
function weekBars(member) {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const active = member?.dates?.has(localDateKey(date));
    const today = localDateKey(date) === localDateKey();
    return `<div class="week-day ${active ? "is-active" : ""} ${today ? "is-today" : ""}"><span>${["一", "二", "三", "四", "五", "六", "日"][index]}</span><i></i></div>`;
  }).join("");
}

function addDays(value, amount) {
  const date = new Date(value);
  date.setDate(date.getDate() + amount);
  return date;
}
function startOfWeek(value = new Date()) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}
function reportPeriodLabel(start, end, type) {
  if (type === "month") return `${start.getFullYear()}年${start.getMonth() + 1}月`;
  const lastDay = addDays(end, -1);
  return `${start.getMonth() + 1}/${start.getDate()}–${lastDay.getMonth() + 1}/${lastDay.getDate()}`;
}
function longestDateRun(dateKeys = []) {
  const dates = [...new Set(dateKeys)].sort();
  let longest = 0;
  let current = 0;
  let previous = null;
  for (const key of dates) {
    const date = new Date(`${key}T12:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    current = previous && (date - previous) / 86400000 === 1 ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = date;
  }
  return longest;
}
function createReport(type, start, end, publishedAt) {
  const grouped = new Map();
  const rows = state.checkins.filter((item) => {
    const date = new Date(item.createdAt);
    return !Number.isNaN(date.getTime()) && date >= start && date < end;
  });
  for (const item of rows) {
    const name = cleanDisplayName(item.name) || "47群友";
    const key = displayNameKey(name) || `id:${item.userId}`;
    if (!grouped.has(key)) grouped.set(key, { name, minutes: 0, checkins: 0, days: new Set(), profileIds: new Set() });
    const member = grouped.get(key);
    member.minutes += parseMinutes(item);
    member.checkins += 1;
    member.days.add(localDateKey(item.createdAt));
    if (item.userId) member.profileIds.add(item.userId);
  }
  const ranking = [...grouped.values()]
    .map((member) => ({ ...member, activeDays: member.days.size, longestStreak: longestDateRun(member.days) }))
    .sort((a, b) => b.minutes - a.minutes || b.activeDays - a.activeDays || a.name.localeCompare(b.name, "zh-CN"));
  const totalMinutes = ranking.reduce((sum, member) => sum + member.minutes, 0);
  const timedRanking = ranking.filter((member) => member.minutes > 0);
  const periodLabel = reportPeriodLabel(start, end, type);
  const reportName = type === "week" ? "上周周报" : `${start.getMonth() + 1}月月报`;
  const daily = [];
  for (let cursor = new Date(start); cursor < end; cursor = addDays(cursor, 1)) {
    const key = localDateKey(cursor);
    const dayRows = rows.filter((item) => localDateKey(item.createdAt) === key);
    daily.push({ key, day: cursor.getDate(), minutes: dayRows.reduce((sum, item) => sum + parseMinutes(item), 0), checkins: dayRows.length });
  }
  return {
    id: `report-${type}-${localDateKey(start)}`,
    feedKind: "report",
    reportType: type,
    reportName,
    periodLabel,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    createdAt: publishedAt.toISOString(),
    totalMinutes,
    activeCount: ranking.length,
    checkinCount: rows.length,
    maxStreak: ranking.reduce((max, member) => Math.max(max, member.longestStreak || 0), 0),
    daily,
    top3: timedRanking.slice(0, 3),
    ranking: timedRanking,
  };
}
function scheduledReports(now = new Date()) {
  const reports = [];
  const currentWeek = startOfWeek(now);
  for (let index = 0; index < 6; index += 1) {
    const end = addDays(currentWeek, -7 * index);
    const start = addDays(end, -7);
    const publishedAt = new Date(end);
    publishedAt.setHours(REPORT_PUBLISH_HOUR, 0, 0, 0);
    if (publishedAt <= now) reports.push(createReport("week", start, end, publishedAt));
  }
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let index = 0; index < 3; index += 1) {
    const end = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - index, 1);
    const start = new Date(end.getFullYear(), end.getMonth() - 1, 1);
    const publishedAt = new Date(end);
    publishedAt.setHours(REPORT_PUBLISH_HOUR, 0, 0, 0);
    if (publishedAt <= now) reports.push(createReport("month", start, end, publishedAt));
  }
  return reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}
function homeFeedItems() {
  return [...state.checkins.map((item) => ({ ...item, feedKind: "checkin" })), ...scheduledReports()]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 50);
}
function reportById(id) { return scheduledReports().find((report) => report.id === id) || null; }

function roundedPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
function shortPosterText(ctx, value, maxWidth) {
  const original = String(value || "—");
  if (ctx.measureText(original).width <= maxWidth) return original;
  let text = original;
  while (text.length > 1 && ctx.measureText(`${text}…`).width > maxWidth) text = text.slice(0, -1);
  return `${text}…`;
}
function posterFont(weight, size) {
  const safeWeight = Math.min(900, Math.max(400, Math.round((Number(weight) || 400) / 100) * 100));
  return `${safeWeight} ${size}px "PingFang SC", "Microsoft YaHei", Arial, sans-serif`;
}
function drawPosterText(ctx, value, x, y, maxWidth, options = {}) {
  const { weight = 800, size = 16, minSize = 9, align = "left", color = "#090909" } = options;
  const original = String(value ?? "—");
  let fittedSize = size;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.font = posterFont(weight, fittedSize);
  while (fittedSize > minSize && ctx.measureText(original).width > maxWidth) {
    fittedSize -= 1;
    ctx.font = posterFont(weight, fittedSize);
  }
  const text = ctx.measureText(original).width <= maxWidth ? original : shortPosterText(ctx, original, maxWidth);
  ctx.fillText(text, x, y);
}
function drawLightning(ctx, x, y, radius = 22) {
  ctx.fillStyle = "#b8ff26";
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#090909"; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 15); ctx.lineTo(x - 8, y + 1); ctx.lineTo(x - 1, y + 1);
  ctx.lineTo(x - 5, y + 16); ctx.lineTo(x + 10, y - 3); ctx.lineTo(x + 2, y - 3); ctx.closePath();
  ctx.fillStyle = "#090909"; ctx.fill();
}
function drawTrophy(ctx, x, y) {
  ctx.save();
  ctx.lineWidth = 4; ctx.strokeStyle = "#090909"; ctx.fillStyle = "#b8ff26";
  roundedPath(ctx, x, y, 78, 62, 13); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12, y + 7); ctx.lineTo(x + 17, y + 48); ctx.lineTo(x + 61, y + 48); ctx.lineTo(x + 66, y + 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(x - 1, y + 24, 17, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 79, y + 24, 17, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 39, y + 62); ctx.lineTo(x + 39, y + 81); ctx.moveTo(x + 17, y + 82); ctx.lineTo(x + 61, y + 82); ctx.stroke();
  ctx.font = posterFont(900, 27); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#fff"; ctx.fillText("★", x + 39, y + 31);
  ctx.restore();
}
function formatReportHours(minutes) {
  const hours = Math.max(0, Number(minutes) || 0) / 60;
  if (hours >= 1000) return Math.round(hours).toLocaleString("zh-CN");
  return hours.toFixed(1).replace(/\.0$/, "");
}
function posterLabelLines(value, maxCharacters = 6, maxLines = 2) {
  const characters = [...String(value || "—")];
  const lines = [];
  for (let index = 0; index < characters.length && lines.length < maxLines; index += maxCharacters) {
    lines.push(characters.slice(index, index + maxCharacters).join(""));
  }
  if (characters.length > maxCharacters * maxLines) {
    const last = [...lines[maxLines - 1]];
    lines[maxLines - 1] = `${last.slice(0, Math.max(1, maxCharacters - 1)).join("")}…`;
  }
  return lines;
}
function reportPosterLayout(report) {
  const ranking = (report.ranking || report.top3 || []).filter((member) => Number(member?.minutes) > 0);
  const remainingRows = Math.ceil(Math.min(8, Math.max(0, ranking.length - 3)) / 4);
  return {
    ranking,
    remainingRows,
    rankingTop: 246,
    rankingBottom: report.reportType === "month" ? 782 : 746,
    footerY: report.reportType === "week" ? 763 : 782,
    height: 810,
  };
}

const REPORT_BACKGROUNDS = {
  week: null,
  month: null,
};
const REPORT_REWARD_ASSETS = [];
const WEEKLY_POSTER_SIZE = { width: 1024, height: 1536 };
const MONTHLY_POSTER_SIZE = { width: 1024, height: 1536 };
const WEEKLY_LAYOUT = {
  title: { x: 216, y: 192, width: 596, height: 96 },
  date: { x: 306, y: 289, width: 412, height: 45 },
  stats: [
    { x: 158, y: 347, width: 174, height: 166 },
    { x: 338, y: 347, width: 172, height: 166 },
    { x: 516, y: 347, width: 172, height: 166 },
    { x: 694, y: 347, width: 174, height: 166 },
  ],
  top3Title: { x: 328, y: 530, width: 366, height: 50 },
  podium: [
    { rank: 2, x: 236, y: 738, width: 164, height: 265, rankX: 258, rankY: 752, character: { x: 248, y: 752, width: 140, height: 145 }, nameY: 909, timeY: 954, countY: 983 },
    { rank: 1, x: 432, y: 631, width: 180, height: 292, rankX: 458, rankY: 651, character: { x: 446, y: 645, width: 152, height: 176 }, nameY: 850, timeY: 887, countY: 913 },
    { rank: 3, x: 684, y: 739, width: 168, height: 264, rankX: 705, rankY: 753, character: { x: 697, y: 753, width: 142, height: 145 }, nameY: 910, timeY: 954, countY: 983 },
  ],
  rewards: { x: 242, y: 1023, width: 545, height: 119 },
  members: { x: 78, y: 1202, cellWidth: 144, cellHeight: 96, columnGap: 0, rowGap: 4, columns: 6, rows: 2 },
  footer: { x: 338, y: 1421, width: 378, height: 49 },
};
const MONTHLY_LAYOUT = {
  date: { x: 326, y: 313, width: 372, height: 44 },
  stats: [
    { x: 126, y: 378, width: 145, height: 164 },
    { x: 283, y: 378, width: 145, height: 164 },
    { x: 440, y: 378, width: 145, height: 164 },
    { x: 597, y: 378, width: 145, height: 164 },
    { x: 754, y: 378, width: 145, height: 164 },
  ],
  members: {
    x: 129,
    y: 652,
    cellWidth: 142,
    cellHeight: 242,
    columnStep: 156,
    rowStep: 254,
    columns: 5,
    rows: 3,
    character: { x: 8, y: 12, width: 126, height: 157 },
    nameY: 185,
    timeY: 217,
  },
};
const WEEKLY_CAT_BOUNDS = {
  aries: { x: 10, y: 34, width: 379, height: 335 }, taurus: { x: 16, y: 12, width: 373, height: 371 },
  gemini: { x: 23, y: 10, width: 363, height: 380 }, cancer: { x: 24, y: 30, width: 364, height: 328 },
  leo: { x: 25, y: 11, width: 356, height: 369 }, virgo: { x: 17, y: 12, width: 364, height: 364 },
  libra: { x: 15, y: 13, width: 368, height: 369 }, scorpio: { x: 32, y: 23, width: 355, height: 361 },
  sagittarius: { x: 27, y: 10, width: 353, height: 380 }, capricorn: { x: 18, y: 14, width: 361, height: 372 },
  aquarius: { x: 10, y: 38, width: 379, height: 337 }, pisces: { x: 29, y: 14, width: 351, height: 362 },
};
const WEEKLY_CAT_VISUALS = {
  aries: { scale: .98, x: 0, y: 2 }, taurus: { scale: .97, x: 0, y: 1 }, gemini: { scale: 1, x: 0, y: 0 },
  cancer: { scale: 1.01, x: 0, y: 2 }, leo: { scale: .99, x: 0, y: 1 }, virgo: { scale: 1, x: 0, y: 0 },
  libra: { scale: .99, x: 0, y: 0 }, scorpio: { scale: 1.02, x: 0, y: 1 }, sagittarius: { scale: 1.01, x: 0, y: 0 },
  capricorn: { scale: 1, x: 0, y: 0 }, aquarius: { scale: .98, x: 0, y: 2 }, pisces: { scale: 1.02, x: 0, y: 0 },
};
const WEEKLY_REWARD_VISUALS = [
  { scale: 1.02, x: 0, y: 0 },
  { scale: 1.01, x: 0, y: -1 },
  { scale: 1.08, x: 0, y: -1 },
  { scale: 1.04, x: 0, y: 0 },
  { scale: 1.04, x: 1, y: -1 },
];
const reportAssetCache = new Map();
function reportAssetRecord(src) {
  if (!src || typeof Image === "undefined") return null;
  if (reportAssetCache.has(src)) return reportAssetCache.get(src);
  const image = new Image();
  const record = { image, loaded: false, failed: false, promise: null };
  record.promise = new Promise((resolve) => {
    image.onload = () => {
      record.loaded = true;
      resolve(record);
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => { paintReportCanvases(); paintProfilePoster(); });
    };
    image.onerror = () => { record.failed = true; resolve(record); };
  });
  image.src = src;
  reportAssetCache.set(src, record);
  return record;
}
function reportMemberVisual(member) {
  const ids = member?.profileIds instanceof Set ? member.profileIds : new Set(member?.profileIds || []);
  const known = memberStats().find((candidate) => candidate.nameKey === displayNameKey(member?.name)
    || [...ids].some((id) => candidate.profileIds?.has(id)));
  const profile = catProfileFor(known || [...ids][0] || member?.name || "47");
  return { profile, descriptor: catProfileDescriptor(profile) };
}
function monthlyZodiacStats(report) {
  const stats = new Map(CAT_FUR_OPTIONS.map((option) => [option.value, {
    ...option,
    minutes: 0,
    checkins: 0,
    members: 0,
  }]));
  for (const member of report.ranking || []) {
    const { descriptor } = reportMemberVisual(member);
    const zodiac = stats.get(descriptor.value);
    if (!zodiac) continue;
    zodiac.minutes += Number(member.minutes) || 0;
    zodiac.checkins += Number(member.checkins) || 0;
    zodiac.members += 1;
  }
  const values = [...stats.values()];
  const winner = [...values].sort((a, b) => b.minutes - a.minutes || b.checkins - a.checkins)[0] || null;
  return { values, winner: winner?.minutes > 0 ? winner : null };
}
function reportAssetSources(report) {
  const sources = [];
  for (const member of report.ranking || []) sources.push(reportMemberVisual(member).descriptor.asset);
  return [...new Set(sources.filter(Boolean))];
}
async function preloadReportAssets(report) {
  const records = reportAssetSources(report).map(reportAssetRecord).filter(Boolean);
  await Promise.all(records.map((record) => record.promise));
}
function drawContainedAsset(ctx, src, x, y, width, height, { crop = false } = {}) {
  const record = reportAssetRecord(src);
  if (!record?.loaded) return false;
  const image = record.image;
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const scale = crop ? Math.max(width / sourceWidth, height / sourceHeight) : Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  return true;
}
function drawFantasyPanel(ctx, x, y, width, height, { fill = "rgba(249,225,174,.9)", stroke = "#7b5331", radius = 10, shadow = true } = {}) {
  if (shadow) {
    ctx.fillStyle = "rgba(55,31,20,.2)";
    roundedPath(ctx, x + 2, y + 3, width, height, radius); ctx.fill();
  }
  ctx.fillStyle = fill; roundedPath(ctx, x, y, width, height, radius); ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = stroke; ctx.stroke();
  ctx.strokeStyle = "rgba(255,244,203,.65)"; ctx.lineWidth = .8;
  roundedPath(ctx, x + 3, y + 3, width - 6, height - 6, Math.max(2, radius - 3)); ctx.stroke();
}
function drawFantasyRibbon(ctx, label, centerX, centerY, width = 190) {
  const height = 28;
  ctx.fillStyle = "rgba(55,31,78,.95)";
  roundedPath(ctx, centerX - width / 2, centerY - height / 2, width, height, 5); ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = "#d5a84d"; ctx.stroke();
  drawPosterText(ctx, label, centerX, centerY + 1, width - 18, { weight: 900, size: 14, minSize: 10, align: "center", color: "#ffe183" });
}
function drawSpark(ctx, x, y, radius = 5, color = "#ffe681") {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -radius); ctx.lineTo(radius * .28, -radius * .28); ctx.lineTo(radius, 0);
  ctx.lineTo(radius * .28, radius * .28); ctx.lineTo(0, radius); ctx.lineTo(-radius * .28, radius * .28);
  ctx.lineTo(-radius, 0); ctx.lineTo(-radius * .28, -radius * .28); ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function drawPawTrail(ctx, points) {
  ctx.save();
  ctx.strokeStyle = "rgba(102,64,43,.5)";
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 8]);
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
  ctx.setLineDash([]);
  points.slice(1, -1).forEach(([x, y], index) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(index % 2 ? -.26 : .26);
    ctx.fillStyle = "rgba(92,54,36,.58)";
    ctx.beginPath(); ctx.ellipse(0, 2, 4.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    [[-4, -3], [0, -5], [4, -3]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(dx, dy, 1.8, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  });
  ctx.restore();
}
function drawRankShield(ctx, rank, centerX, centerY, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(centerX - 13, centerY - 12); ctx.lineTo(centerX + 13, centerY - 12);
  ctx.lineTo(centerX + 11, centerY + 7); ctx.lineTo(centerX, centerY + 15);
  ctx.lineTo(centerX - 11, centerY + 7); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = "#f7df9a"; ctx.stroke();
  drawPosterText(ctx, rank, centerX, centerY - 1, 20, { weight: 950, size: 14, align: "center", color: "#fff5d0" });
  ctx.restore();
}
function drawReportCat(ctx, member, x, y, width, height) {
  const { descriptor } = reportMemberVisual(member || { name: "47" });
  if (!drawContainedAsset(ctx, descriptor.asset, x, y, width, height)) {
    drawPosterText(ctx, member ? initials(member.name) : "—", x + width / 2, y + height / 2, width - 8, { weight: 900, size: Math.max(12, Math.round(width * .32)), align: "center", color: "#3c2519" });
  }
}
function drawWeeklyCat(ctx, member, box, roleScale = 1) {
  const { descriptor } = reportMemberVisual(member || { name: "47" });
  const record = reportAssetRecord(descriptor.asset);
  if (!record?.loaded) {
    drawPosterText(ctx, member ? initials(member.name) : "—", box.x + box.width / 2, box.y + box.height / 2, box.width - 12, { weight: 900, size: Math.max(24, Math.round(box.width * .3)), align: "center", color: "#3c2519" });
    return;
  }
  const image = record.image;
  const source = WEEKLY_CAT_BOUNDS[descriptor.value] || { x: 0, y: 0, width: image.naturalWidth || image.width, height: image.naturalHeight || image.height };
  const visual = WEEKLY_CAT_VISUALS[descriptor.value] || { scale: 1, x: 0, y: 0 };
  const scale = Math.min(box.width / source.width, box.height / source.height) * visual.scale * roleScale;
  const width = source.width * scale;
  const height = source.height * scale;
  const x = box.x + (box.width - width) / 2 + visual.x;
  const y = box.y + (box.height - height) / 2 + visual.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  ctx.drawImage(image, source.x, source.y, source.width, source.height, x, y, width, height);
  ctx.restore();
}
function drawWeeklyRewardAsset(ctx, index, box) {
  const record = reportAssetRecord(REPORT_REWARD_ASSETS[index]);
  if (!record?.loaded) return;
  const image = record.image;
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const visual = WEEKLY_REWARD_VISUALS[index] || { scale: 1, x: 0, y: 0 };
  const scale = Math.min(box.width / sourceWidth, box.height / sourceHeight) * visual.scale;
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  ctx.drawImage(image, box.x + (box.width - width) / 2 + visual.x, box.y + (box.height - height) / 2 + visual.y, width, height);
}
function drawWeeklyStatIcon(ctx, glyph, x, y, color) {
  ctx.save();
  ctx.font = `30px Phosphor`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(glyph, x, y);
  ctx.restore();
}
function drawReportTitle(ctx, report) {
  const month = report.reportType === "month";
  if (month) {
    drawPosterText(ctx, "本月训练月报", 270, 116, 390, { weight: 950, size: 34, minSize: 27, align: "center", color: "#352017" });
    drawPosterText(ctx, "MONTHLY TRAINING REPORT", 270, 148, 300, { weight: 900, size: 10.5, align: "center", color: "#604127" });
    ctx.fillStyle = "rgba(61,39,91,.98)"; roundedPath(ctx, 174, 159, 192, 25, 4); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = "#d5a84d"; ctx.stroke();
    drawPosterText(ctx, report.periodLabel, 270, 172, 176, { weight: 900, size: 11.5, minSize: 9, align: "center", color: "#ffe1a0" });
    return;
  }
  drawPosterText(ctx, "WEEKLY REPORT", 270, 78, 270, { weight: 900, size: 11, align: "center", color: "#604127" });
  drawPosterText(ctx, "上周训练周报", 270, 122, 420, { weight: 950, size: 39, minSize: 29, align: "center", color: "#352017" });
  drawPosterText(ctx, report.periodLabel, 270, 162, 190, { weight: 900, size: 14, minSize: 10, align: "center", color: "#ffe1a0" });
}
function drawReportMetrics(ctx, report) {
  const averageMinutes = report.activeCount ? Math.round(report.totalMinutes / report.activeCount) : 0;
  const metrics = report.reportType === "month"
    ? [["总训练时长", formatReportHours(report.totalMinutes), "小时"], ["活跃人数", report.activeCount, "人"], ["总打卡数", report.checkinCount, "次"], ["最长连续", report.maxStreak || 0, "天"], ["人均时长", formatReportHours(averageMinutes), "小时"]]
    : [["累计时长", formatReportHours(report.totalMinutes), "小时"], ["活跃人数", report.activeCount, "人"], ["打卡次数", report.checkinCount, "次"], ["人均时长", formatReportHours(averageMinutes), "小时"]];
  const month = report.reportType === "month";
  const left = month ? 67 : 82;
  const gap = month ? 4 : 4;
  const totalWidth = month ? 435 : 377;
  const width = (totalWidth - gap * (metrics.length - 1)) / metrics.length;
  const top = month ? 198 : 183;
  metrics.forEach(([label, value, unit], index) => {
    const x = left + index * (width + gap);
    drawPosterText(ctx, label, x + width / 2, top + 18, width - 9, { weight: 800, size: month ? 8 : 8.8, minSize: 6.5, align: "center", color: "#68452d" });
    drawPosterText(ctx, value, x + width / 2, top + 48, width - 8, { weight: 950, size: month ? 23 : 27, minSize: 14, align: "center", color: "#40281c" });
    drawPosterText(ctx, unit, x + width / 2, top + 70, width - 8, { weight: 800, size: 8, minSize: 6.5, align: "center", color: "#68452d" });
  });
}
function drawCompactMemberRows(ctx, report, top) {
  const remaining = (report.ranking || []).slice(3);
  const visible = remaining.slice(0, 12);
  drawPosterText(ctx, "其他训练成员", 270, top - 15, 178, { weight: 900, size: 12, minSize: 9, align: "center", color: "#ffe7a0" });
  if (!remaining.length) {
    drawPosterText(ctx, "本期暂无其他有训练时长的成员", 270, top + 27, 420, { weight: 800, size: 9, align: "center", color: "#735039" });
    return;
  }
  visible.forEach((member, index) => {
    const column = index % 6;
    const row = Math.floor(index / 6);
    const width = 73;
    const x = 43 + column * 76;
    const y = top + row * 56;
    const nameLines = posterLabelLines(member.name, 6, 2);
    drawReportCat(ctx, member, x + 3, y + 6, 28, 28);
    if (nameLines.length === 1) {
      drawPosterText(ctx, nameLines[0], x + 34, y + 13, width - 35, { weight: 900, size: 6.1, minSize: 4.7, color: "#3b2519" });
    } else {
      drawPosterText(ctx, nameLines[0], x + 34, y + 9, width - 35, { weight: 900, size: 5.3, minSize: 4.5, color: "#3b2519" });
      drawPosterText(ctx, nameLines[1], x + 34, y + 16, width - 35, { weight: 900, size: 5.3, minSize: 4.5, color: "#3b2519" });
    }
    drawPosterText(ctx, `${formatReportHours(member.minutes)}h`, x + 34, y + 28, width - 35, { weight: 850, size: 6, minSize: 4.5, color: "#735039" });
    drawPosterText(ctx, `${member.checkins}次`, x + width / 2, y + 39, width - 8, { weight: 800, size: 6, minSize: 4.5, align: "center", color: "#735039" });
  });
  if (remaining.length > visible.length) drawPosterText(ctx, `另有 ${remaining.length - visible.length} 位成员`, 493, top + 111, 92, { weight: 800, size: 5.8, align: "right", color: "#765239" });
}
function drawLegacyReportPoster(canvas, report) {
  const baseWidth = 540;
  const layout = reportPosterLayout(report);
  const scale = canvas.width / baseWidth;
  const targetHeight = Math.round(layout.height * scale);
  if (canvas.height !== targetHeight) canvas.height = targetHeight;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, baseWidth, layout.height);
  ctx.fillStyle = "#f4f4ef"; ctx.fillRect(0, 0, baseWidth, layout.height);
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#090909"; roundedPath(ctx, 28, 24, 484, 64, 22); ctx.fill();
  drawLightning(ctx, 59, 56, 17);
  drawPosterText(ctx, "嘎巴47", 88, 49, 180, { weight: 950, size: 20, color: "#ffffff" });
  drawPosterText(ctx, "一起运动 · 一起变强", 88, 67, 180, { weight: 650, size: 9, color: "#b8ff26" });
  drawPosterText(ctx, report.periodLabel, 488, 56, 180, { weight: 800, size: 12, minSize: 9, align: "right", color: "#ffffff" });

  ctx.fillStyle = "#090909"; roundedPath(ctx, 34, 116, 478, 246, 28); ctx.fill();
  ctx.fillStyle = "#b8ff26"; roundedPath(ctx, 28, 108, 478, 246, 28); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#090909"; ctx.stroke();
  const month = new Date(report.periodStart).getMonth() + 1;
  const reportTitle = report.reportType === "week" ? "上周训练周报" : `${month}月训练月报`;
  drawPosterText(ctx, report.reportType === "week" ? "WEEKLY REPORT" : "MONTHLY REPORT", 52, 137, 300, { weight: 900, size: 11 });
  drawPosterText(ctx, reportTitle, 52, 178, 422, { weight: 950, size: 42, minSize: 32 });
  ctx.fillStyle = "#ffffff"; roundedPath(ctx, 364, 128, 112, 34, 17); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#090909"; ctx.stroke();
  drawPosterText(ctx, report.reportType === "week" ? "上周结算" : "月度结算", 420, 146, 84, { weight: 900, size: 12, align: "center" });
  const averageMinutes = report.activeCount ? Math.round(report.totalMinutes / report.activeCount) : 0;
  const metrics = [
    ["累计时长", formatReportHours(report.totalMinutes), "小时"],
    ["活跃人数", report.activeCount, "人"],
    ["打卡次数", report.checkinCount, "次"],
    ["人均时长", formatReportHours(averageMinutes), "小时"],
  ];
  ctx.beginPath(); ctx.moveTo(52, 211); ctx.lineTo(482, 211); ctx.lineWidth = 1.5; ctx.strokeStyle = "#090909"; ctx.stroke();
  metrics.forEach(([label, value, unit], index) => {
    const left = 52 + index * 107.5;
    const center = left + 53.75;
    if (index) { ctx.beginPath(); ctx.moveTo(left, 226); ctx.lineTo(left, 306); ctx.lineWidth = 1.1; ctx.strokeStyle = "rgba(9, 9, 9, .35)"; ctx.stroke(); }
    drawPosterText(ctx, label, center, 230, 94, { weight: 800, size: 10, minSize: 8, align: "center", color: "#3f3f3a" });
    drawPosterText(ctx, value, center, 270, 92, { weight: 950, size: 31, minSize: 20, align: "center" });
    drawPosterText(ctx, unit, center, 297, 82, { weight: 800, size: 9, minSize: 8, align: "center", color: "#3f3f3a" });
  });
  drawPosterText(ctx, `统计周期  ${report.periodLabel}`, 52, 331, 410, { weight: 750, size: 12, minSize: 9 });

  ctx.fillStyle = "#ffffff"; roundedPath(ctx, 28, layout.rankingTop, 484, layout.rankingBottom - layout.rankingTop, 24); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = "#090909"; ctx.stroke();
  ctx.fillStyle = "#090909"; roundedPath(ctx, 44, 398, 130, 32, 16); ctx.fill();
  drawPosterText(ctx, "♛  时长 TOP 3", 109, 415, 108, { weight: 900, size: 13, align: "center", color: "#ffffff" });
  drawPosterText(ctx, "按小时排名", 486, 415, 120, { weight: 750, size: 10, align: "right", color: "#74746f" });
  const podiumSlots = [
    { rank: 2, x: 44, y: 586, width: 148, height: 160, avatarY: 552, avatarRadius: 30, color: "#e3e6ea", nameY: 618, checkinY: 638, scoreY: 675, unitY: 701, labelY: 727 },
    { rank: 1, x: 190, y: 520, width: 160, height: 226, avatarY: 482, avatarRadius: 36, color: "#b8ff26", nameY: 558, checkinY: 579, scoreY: 624, unitY: 654, labelY: 718 },
    { rank: 3, x: 348, y: 618, width: 148, height: 128, avatarY: 588, avatarRadius: 28, color: "#f1bd84", nameY: 648, checkinY: 666, scoreY: 694, unitY: 716, labelY: 733 },
  ];
  podiumSlots.forEach((slot) => {
    const member = report.top3[slot.rank - 1] || null;
    const center = slot.x + slot.width / 2;
    ctx.fillStyle = slot.color; roundedPath(ctx, slot.x, slot.y, slot.width, slot.height, 18); ctx.fill();
    ctx.lineWidth = slot.rank === 1 ? 3 : 2; ctx.strokeStyle = "#090909"; ctx.stroke();

    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(center, slot.avatarY, slot.avatarRadius, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = slot.rank === 1 ? 3 : 2.2; ctx.strokeStyle = "#090909"; ctx.stroke();
    drawPosterText(ctx, member ? initials(member.name) : "—", center, slot.avatarY + 1, slot.avatarRadius * 1.35, { weight: 900, size: slot.rank === 1 ? 24 : 20, minSize: 14, align: "center" });
    if (slot.rank === 1) {
      ctx.fillStyle = "#090909"; roundedPath(ctx, center - 22, 438, 44, 26, 13); ctx.fill();
      drawPosterText(ctx, "♛", center, 452, 28, { weight: 900, size: 17, align: "center", color: "#ffffff" });
    }

    ctx.fillStyle = "#090909"; ctx.beginPath(); ctx.arc(slot.x + 19, slot.y + 19, 15, 0, Math.PI * 2); ctx.fill();
    drawPosterText(ctx, slot.rank, slot.x + 19, slot.y + 20, 20, { weight: 900, size: 13, align: "center", color: "#ffffff" });
    drawPosterText(ctx, member?.name || "等待上榜", center, slot.nameY, slot.width - 30, { weight: 900, size: slot.rank === 1 ? 15 : 13, minSize: 9, align: "center" });
    drawPosterText(ctx, member ? `${member.checkins} 次打卡` : "完成一次训练", center, slot.checkinY, slot.width - 30, { weight: 700, size: 9, minSize: 8, align: "center", color: "#565650" });
    drawPosterText(ctx, member ? formatReportHours(member.minutes) : "—", center, slot.scoreY, slot.width - 24, { weight: 900, size: slot.rank === 1 ? 35 : 28, minSize: 18, align: "center" });
    drawPosterText(ctx, member ? "小时" : "待挑战", center, slot.unitY, slot.width - 30, { weight: 700, size: 9, minSize: 8, align: "center", color: "#565650" });
    drawPosterText(ctx, slot.rank === 1 ? "冠军" : `第 ${slot.rank} 名`, center, slot.labelY, slot.width - 30, { weight: 900, size: 11, align: "center" });
  });
  ctx.beginPath(); ctx.moveTo(46, 746); ctx.lineTo(494, 746); ctx.lineWidth = 3; ctx.strokeStyle = "#090909"; ctx.stroke();

  const remaining = layout.ranking.slice(3);
  if (remaining.length) {
    drawPosterText(ctx, "其他训练成员", 44, 780, 170, { weight: 900, size: 13 });
    drawPosterText(ctx, `共 ${layout.ranking.length} 人有训练时长`, 494, 780, 220, { weight: 750, size: 9, minSize: 8, align: "right", color: "#74746f" });
    remaining.forEach((member, index) => {
      const column = index % 3;
      const row = Math.floor(index / 3);
      const width = 145.33;
      const x = 44 + column * (width + 8);
      const y = 806 + row * 74;
      ctx.fillStyle = "#f4f4ef"; roundedPath(ctx, x, y, width, 62, 14); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#090909"; ctx.stroke();
      ctx.fillStyle = "#090909"; ctx.beginPath(); ctx.arc(x + 16, y + 17, 11, 0, Math.PI * 2); ctx.fill();
      drawPosterText(ctx, index + 4, x + 16, y + 18, 17, { weight: 900, size: 9, minSize: 8, align: "center", color: "#ffffff" });
      drawPosterText(ctx, member.name, x + 32, y + 17, width - 42, { weight: 900, size: 11, minSize: 8 });
      drawPosterText(ctx, `${formatReportHours(member.minutes)} 小时 · ${member.checkins} 次`, x + width / 2, y + 44, width - 18, { weight: 800, size: 11, minSize: 8, align: "center", color: "#50504b" });
    });
  }

  drawLightning(ctx, 49, layout.footerY, 17);
  drawPosterText(ctx, "每一次打卡，都算数。", 78, layout.footerY - 5, 250, { weight: 950, size: 16 });
  drawPosterText(ctx, "嘎巴47 · 47群训练记录", 506, layout.footerY + 5, 210, { weight: 700, size: 9, align: "right", color: "#6c6c68" });
}

function drawWeeklyHeader(ctx, report) {
  const title = WEEKLY_LAYOUT.title;
  const date = WEEKLY_LAYOUT.date;
  drawPosterText(ctx, "WEEKLY REPORT", 512, 143, 320, { weight: 900, size: 24, minSize: 20, align: "center", color: "#604127" });
  drawPosterText(ctx, "上周训练周报", title.x + title.width / 2, title.y + title.height / 2 + 2, title.width - 44, { weight: 900, size: 67, minSize: 58, align: "center", color: "#352017" });
  drawPosterText(ctx, report.periodLabel, date.x + date.width / 2, date.y + date.height / 2, date.width - 60, { weight: 900, size: 31, minSize: 24, align: "center", color: "#ffe1a0" });
}
function drawWeeklyMetrics(ctx, report) {
  const averageMinutes = report.activeCount ? Math.round(report.totalMinutes / report.activeCount) : 0;
  const metrics = [
    { glyph: "\ue2b2", label: "累计时长", value: formatReportHours(report.totalMinutes), unit: "小时", color: "#73509d" },
    { glyph: "\ue68e", label: "活跃人数", value: report.activeCount, unit: "人", color: "#547aa0" },
    { glyph: "\ue712", label: "打卡次数", value: report.checkinCount, unit: "次", color: "#708547" },
    { glyph: "\ue19a", label: "人均时长", value: formatReportHours(averageMinutes), unit: "小时", color: "#ad5e67" },
  ];
  metrics.forEach((metric, index) => {
    const card = WEEKLY_LAYOUT.stats[index];
    const centerX = card.x + card.width / 2;
    drawWeeklyStatIcon(ctx, metric.glyph, centerX - 48, card.y + 39, metric.color);
    drawPosterText(ctx, metric.label, centerX + 13, card.y + 39, card.width - 66, { weight: 850, size: 19, minSize: 16, align: "center", color: "#68452d" });
    drawPosterText(ctx, metric.value, centerX, card.y + 94, card.width - 26, { weight: 900, size: 53, minSize: 38, align: "center", color: "#3b2519" });
    drawPosterText(ctx, metric.unit, centerX, card.y + 137, card.width - 28, { weight: 850, size: 18, minSize: 15, align: "center", color: "#68452d" });
  });
}
function drawWeeklyRankCard(ctx, report, slot) {
  const member = report.top3?.[slot.rank - 1] || null;
  drawPosterText(ctx, slot.rank, slot.rankX, slot.rankY, 34, { weight: 900, size: slot.rank === 1 ? 30 : 32, minSize: 24, align: "center", color: slot.rank === 1 ? "#9a5a16" : "#fff3cc" });
  ctx.save();
  if (slot.rank === 1) {
    ctx.shadowColor = "rgba(255,206,68,.8)";
    ctx.shadowBlur = 14;
  }
  drawWeeklyCat(ctx, member, slot.character, slot.rank === 1 ? 1.06 : 1);
  ctx.restore();
  const centerX = slot.x + slot.width / 2;
  drawPosterText(ctx, member?.name || "等待上榜", centerX, slot.nameY, slot.width - 28, { weight: 900, size: slot.rank === 1 ? 19 : 17, minSize: 11, align: "center", color: "#3b2519" });
  drawPosterText(ctx, member ? `${formatReportHours(member.minutes)} 小时` : "—", centerX, slot.timeY, slot.width - 24, { weight: 900, size: slot.rank === 1 ? 34 : 30, minSize: 22, align: "center", color: "#3b2519" });
  drawPosterText(ctx, member ? `${member.checkins} 次打卡` : "完成一次训练", centerX, slot.countY, slot.width - 28, { weight: 800, size: 14, minSize: 11, align: "center", color: "#6f4d35" });
}
function drawWeeklyPodium(ctx, report) {
  const title = WEEKLY_LAYOUT.top3Title;
  drawPosterText(ctx, "时长 TOP 3", title.x + title.width / 2, title.y + title.height / 2 + 1, title.width - 90, { weight: 900, size: 27, minSize: 23, align: "center", color: "#ffe7a0" });
  WEEKLY_LAYOUT.podium.forEach((slot) => drawWeeklyRankCard(ctx, report, slot));
}
function drawWeeklyRewards(ctx, report) {
  const ranking = report.ranking || [];
  const mostCheckins = [...ranking].sort((a, b) => b.checkins - a.checkins || b.minutes - a.minutes)[0];
  const mostActive = [...ranking].sort((a, b) => b.activeDays - a.activeDays || b.minutes - a.minutes)[0];
  const rewards = [
    { label: "勇气水晶", value: ranking[0]?.name || "待解锁" },
    { label: "坚持勋章", value: mostActive?.name || "待解锁" },
    { label: "猫爪金币", value: mostCheckins?.name || "待解锁" },
    { label: "力量徽章", value: `${report.checkinCount}次` },
    { label: "喵喵鱼骨", value: `${formatReportHours(report.totalMinutes)}小时` },
  ];
  const region = WEEKLY_LAYOUT.rewards;
  drawPosterText(ctx, "冒险奖励", region.x + region.width / 2, region.y + 7, 190, { weight: 900, size: 24, minSize: 20, align: "center", color: "#ffe7a0" });
  const columnWidth = region.width / rewards.length;
  rewards.forEach((reward, index) => {
    const x = region.x + index * columnWidth;
    const centerX = x + columnWidth / 2;
    drawWeeklyRewardAsset(ctx, index, { x: centerX - 36, y: region.y + 21, width: 72, height: 62 });
    drawPosterText(ctx, reward.label, centerX, region.y + 88, columnWidth - 10, { weight: 850, size: 14, minSize: 11, align: "center", color: "#e7bb66" });
    drawPosterText(ctx, reward.value, centerX, region.y + 108, columnWidth - 12, { weight: 900, size: 13, minSize: 9, align: "center", color: "#fff1be" });
  });
}
function drawWeeklyMemberItem(ctx, member, index) {
  const region = WEEKLY_LAYOUT.members;
  const column = index % region.columns;
  const row = Math.floor(index / region.columns);
  const x = region.x + column * (region.cellWidth + region.columnGap);
  const y = region.y + row * (region.cellHeight + region.rowGap);
  drawWeeklyCat(ctx, member, { x: x + 6, y: y + 12, width: 59, height: 68 }, .98);
  drawPosterText(ctx, member.name, x + 68, y + 35, region.cellWidth - 74, { weight: 900, size: 16, minSize: 10.5, color: "#3b2519" });
  drawPosterText(ctx, `${formatReportHours(member.minutes)}小时 · ${member.checkins}次`, x + 68, y + 65, region.cellWidth - 74, { weight: 800, size: 11.5, minSize: 9.8, color: "#735039" });
}
function drawWeeklyMembers(ctx, report) {
  drawPosterText(ctx, "其他训练成员", 512, 1178, 260, { weight: 900, size: 25, minSize: 21, align: "center", color: "#ffe7a0" });
  (report.ranking || []).slice(3, 15).forEach((member, index) => drawWeeklyMemberItem(ctx, member, index));
}
function drawWeeklyFooter(ctx) {
  const footer = WEEKLY_LAYOUT.footer;
  drawPosterText(ctx, "每一次打卡，都是成长的足迹！", footer.x + footer.width / 2, footer.y + footer.height / 2 + 1, footer.width - 24, { weight: 900, size: 22, minSize: 18, align: "center", color: "#43291c" });
}
function drawWeeklyReportPoster(canvas, report) {
  canvas.width = WEEKLY_POSTER_SIZE.width;
  canvas.height = WEEKLY_POSTER_SIZE.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#f7f2e8"; ctx.fillRect(0, 0, WEEKLY_POSTER_SIZE.width, WEEKLY_POSTER_SIZE.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.textBaseline = "middle";

  const ink = "#30251f";
  const coral = "#ee745b";
  const coralDark = "#df553d";
  const sage = "#a9bda0";
  const softSage = "#dce8d7";
  const paper = "#fffdf8";
  const ranking = report.ranking || [];
  const top3 = report.top3 || [];

  // 冲线封面：以大面积珊瑚色和用户自己的猫建立第一视觉焦点。
  ctx.fillStyle = coral;
  ctx.beginPath();
  ctx.moveTo(0, 55); ctx.lineTo(1024, 55); ctx.lineTo(1024, 326); ctx.lineTo(0, 395); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = sage;
  ctx.beginPath();
  ctx.moveTo(760, 55); ctx.lineTo(1024, 55); ctx.lineTo(1024, 326); ctx.lineTo(875, 348); ctx.closePath();
  ctx.fill();
  drawPosterText(ctx, "上周", 58, 154, 510, { weight: 950, size: 86, minSize: 74, color: paper });
  drawPosterText(ctx, "训练周报", 58, 254, 610, { weight: 950, size: 94, minSize: 74, color: ink });
  ctx.fillStyle = paper; roundedPath(ctx, 62, 310, 284, 56, 28); ctx.fill();
  drawPosterText(ctx, report.periodLabel, 204, 339, 240, { weight: 900, size: 27, minSize: 22, align: "center", color: coralDark });
  drawWeeklyCat(ctx, top3[0], { x: 650, y: 28, width: 330, height: 340 }, 1.08);

  // 核心成绩：一分钟也不折算丢失，保存海报时能直接读出总量。
  ctx.fillStyle = paper; roundedPath(ctx, 30, 420, 964, 196, 34); ctx.fill();
  ctx.shadowColor = "rgba(71,50,38,.09)"; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
  ctx.strokeStyle = "rgba(85,64,51,.14)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  drawPosterText(ctx, "本周总训练时长", 60, 457, 350, { weight: 900, size: 24, minSize: 20, color: ink });
  drawPosterText(ctx, Math.round(report.totalMinutes || 0), 56, 536, 295, { weight: 950, size: 103, minSize: 74, color: coralDark });
  drawPosterText(ctx, "分钟", 335, 554, 92, { weight: 900, size: 29, minSize: 24, color: ink });
  ctx.beginPath(); ctx.moveTo(445, 454); ctx.lineTo(445, 584); ctx.lineWidth = 2; ctx.strokeStyle = "#c9bfb4"; ctx.stroke();
  const compactStats = [
    [report.checkinCount || 0, "次", "打卡"],
    [report.activeCount || 0, "位", "成员"],
    [report.maxStreak || 0, "天", "最长连续"],
  ];
  compactStats.forEach(([value, unit, label], index) => {
    const x = 470 + index * 166;
    ctx.fillStyle = index === 1 ? "#f7ddd4" : softSage; roundedPath(ctx, x, 452, 146, 132, 24); ctx.fill();
    drawPosterText(ctx, value, x + 56, 495, 74, { weight: 950, size: 54, minSize: 40, align: "center", color: ink });
    drawPosterText(ctx, unit, x + 109, 507, 44, { weight: 900, size: 22, minSize: 18, align: "center", color: ink });
    drawPosterText(ctx, label, x + 73, 550, 118, { weight: 850, size: 18, minSize: 15, align: "center", color: ink });
  });

  // 方案三中最有效的七日热力跑道，删去坐标轴与装饰性标注。
  ctx.fillStyle = paper; roundedPath(ctx, 30, 640, 964, 220, 34); ctx.fill();
  ctx.strokeStyle = "rgba(85,64,51,.12)"; ctx.lineWidth = 2; ctx.stroke();
  drawPosterText(ctx, "本周训练热力", 60, 682, 340, { weight: 950, size: 31, minSize: 26, color: ink });
  const daily = (report.daily || []).slice(0, 7);
  const dailyPeak = Math.max(1, ...daily.map((day) => Number(day.minutes) || 0));
  ctx.fillStyle = "#f8d7ca"; roundedPath(ctx, 60, 718, 904, 90, 45); ctx.fill();
  ctx.strokeStyle = coral; ctx.lineWidth = 7; ctx.stroke();
  const labels = ["一", "二", "三", "四", "五", "六", "日"];
  labels.forEach((label, index) => {
    const day = daily[index] || { minutes: 0 };
    const intensity = Math.max(0, Math.min(1, (Number(day.minutes) || 0) / dailyPeak));
    const centerX = 126 + index * 128;
    ctx.fillStyle = paper; roundedPath(ctx, centerX - 50, 733, 100, 61, 18); ctx.fill();
    ctx.font = "40px Phosphor"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = intensity > .62 ? coralDark : intensity > 0 ? `rgba(108,143,97,${.5 + intensity * .45})` : "#d8d3cb";
    ctx.fillText("\ue648", centerX, 765);
    drawPosterText(ctx, label, centerX, 829, 56, { weight: 900, size: 18, minSize: 16, align: "center", color: ink });
  });

  drawPosterText(ctx, "本周训练搭子", 48, 914, 330, { weight: 950, size: 33, minSize: 28, color: ink });
  drawPosterText(ctx, "TOP 3", 338, 914, 190, { weight: 950, size: 37, minSize: 31, color: coralDark });
  const podium = [
    { member: top3[1], rank: 2, x: 30, y: 974, w: 302, h: 304, color: "#f5c77f" },
    { member: top3[0], rank: 1, x: 361, y: 936, w: 302, h: 342, color: softSage },
    { member: top3[2], rank: 3, x: 692, y: 984, w: 302, h: 294, color: "#f1d8cd" },
  ];
  podium.forEach((slot) => {
    ctx.fillStyle = slot.color; roundedPath(ctx, slot.x, slot.y, slot.w, slot.h, 32); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = slot.rank === 1 ? 4 : 3; ctx.stroke();
    ctx.fillStyle = slot.rank === 1 ? coral : sage; roundedPath(ctx, slot.x + 18, slot.y + 18, 52, 45, 15); ctx.fill();
    drawPosterText(ctx, slot.rank, slot.x + 44, slot.y + 41, 36, { weight: 950, size: 26, align: "center", color: paper });
    drawWeeklyCat(ctx, slot.member, { x: slot.x + 39, y: slot.y + 6, width: 224, height: 210 }, 1.08);
    drawPosterText(ctx, slot.member?.name || "等待上榜", slot.x + slot.w / 2, slot.y + slot.h - 82, slot.w - 38, { weight: 950, size: 25, minSize: 17, align: "center", color: ink });
    drawPosterText(ctx, slot.member ? `${formatReportHours(slot.member.minutes)} 小时 · ${slot.member.checkins} 次` : "完成一次训练", slot.x + slot.w / 2, slot.y + slot.h - 40, slot.w - 36, { weight: 850, size: 19, minSize: 14, align: "center", color: slot.member ? "#62564e" : "#8c8178" });
  });

  // 用实际参训成员生成猫队合照；成员少时也不留下大片空白。
  const lineup = ranking.slice(0, 8);
  drawPosterText(ctx, "本周猫队合照", 48, 1329, 280, { weight: 950, size: 28, minSize: 23, color: ink });
  if (lineup.length) {
    const cellWidth = Math.min(118, 900 / lineup.length);
    const startX = 512 - cellWidth * lineup.length / 2;
    lineup.forEach((member, index) => {
      const x = startX + index * cellWidth;
      drawWeeklyCat(ctx, member, { x, y: 1348, width: cellWidth, height: 88 }, .96);
      drawPosterText(ctx, member.name, x + cellWidth / 2, 1442, cellWidth - 8, { weight: 850, size: 13, minSize: 9, align: "center", color: "#6c625a" });
    });
  } else {
    drawPosterText(ctx, "这一周还在热身，下一次到场就从你开始。", 512, 1397, 780, { weight: 850, size: 23, minSize: 18, align: "center", color: "#7c7168" });
  }
  drawPosterText(ctx, "每一次到场，都值得为这一周鼓掌。", 512, 1490, 780, { weight: 900, size: 24, minSize: 20, align: "center", color: ink });
  ctx.beginPath(); ctx.moveTo(212, 1520); ctx.lineTo(812, 1520); ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.strokeStyle = coral; ctx.stroke();
}
function monthlyPeriodRange(report) {
  const start = new Date(report.periodStart);
  const end = addDays(new Date(report.periodEnd), -1);
  return `${start.getFullYear()}年${start.getMonth() + 1}月${start.getDate()}日 - ${end.getMonth() + 1}月${end.getDate()}日`;
}
function drawMonthlyHeader(ctx, report) {
  const region = MONTHLY_LAYOUT.date;
  ctx.save();
  ctx.fillStyle = "rgba(65,38,91,.97)";
  roundedPath(ctx, region.x, region.y, region.width, region.height, 8); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#c89c48"; ctx.stroke();
  drawPosterText(ctx, monthlyPeriodRange(report), region.x + region.width / 2, region.y + region.height / 2 + 1, region.width - 34, { weight: 900, size: 24, minSize: 20, align: "center", color: "#ffe19b" });
  ctx.restore();
}
function drawMonthlyMetrics(ctx, report) {
  const averageMinutes = report.activeCount ? Math.round(report.totalMinutes / report.activeCount) : 0;
  const values = [
    formatReportHours(report.totalMinutes),
    report.activeCount,
    report.checkinCount,
    report.maxStreak || 0,
    formatReportHours(averageMinutes),
  ];
  MONTHLY_LAYOUT.stats.forEach((card, index) => {
    drawPosterText(ctx, values[index], card.x + card.width / 2, card.y + 105, card.width - 22, { weight: 900, size: 46, minSize: 34, align: "center", color: "#4f2f72" });
  });
}
function drawMonthlyMemberCard(ctx, member, index) {
  const region = MONTHLY_LAYOUT.members;
  const column = index % region.columns;
  const row = Math.floor(index / region.columns);
  const x = region.x + column * region.columnStep;
  const y = region.y + row * region.rowStep;
  drawWeeklyCat(ctx, member, {
    x: x + region.character.x,
    y: y + region.character.y,
    width: region.character.width,
    height: region.character.height,
  }, .99);
  const nameCharacters = [...String(member.name || "47群友")];
  const displayName = nameCharacters.length > 8 ? `${nameCharacters.slice(0, 7).join("")}…` : nameCharacters.join("");
  drawPosterText(ctx, displayName, x + region.cellWidth / 2, y + region.nameY, region.cellWidth - 18, {
    weight: 900,
    size: 17,
    minSize: 12.5,
    align: "center",
    color: "#3b2519",
  });
  drawPosterText(ctx, `${formatReportHours(member.minutes)} 小时`, x + region.cellWidth / 2, y + region.timeY, region.cellWidth - 14, {
    weight: 900,
    size: 24,
    minSize: 17,
    align: "center",
    color: "#513078",
  });
}
function drawMonthlyMembers(ctx, report) {
  const region = MONTHLY_LAYOUT.members;
  const capacity = region.columns * region.rows;
  const members = (report.ranking || []).filter((member) => Number(member.minutes) > 0).slice(0, capacity);
  if (!members.length) {
    drawPosterText(ctx, "本月暂无训练记录", 512, 905, 430, {
      weight: 900,
      size: 30,
      minSize: 24,
      align: "center",
      color: "rgba(79,47,114,.72)",
    });
    return;
  }
  members.forEach((member, index) => drawMonthlyMemberCard(ctx, member, index));
}
function drawMonthlyStar(ctx, report) {
  const star = report.top3?.[0] || null;
  const region = MONTHLY_LAYOUT.star;
  ctx.save();
  ctx.shadowColor = "rgba(255,217,83,.86)";
  ctx.shadowBlur = 18;
  drawWeeklyCat(ctx, star, region.character, 1.04);
  ctx.restore();
  const descriptor = star ? reportMemberVisual(star).descriptor : null;
  const starName = star ? `${descriptor?.label || "星座猫"} · ${star.name}` : "本月之星等待揭晓";
  drawPosterText(ctx, starName, region.name.x + region.name.width / 2, region.name.y + region.name.height / 2, region.name.width - 18, { weight: 900, size: 19, minSize: 12, align: "center", color: "#ffe6a1" });
  drawPosterText(ctx, star ? "坚持是星光，照亮成长的轨迹！" : "完成一次训练，点亮本月星光", 282, region.quoteY, 244, { weight: 800, size: 14, minSize: 11, align: "center", color: "#5f3a2a" });
  const values = star ? [formatReportHours(star.minutes), star.checkins, star.longestStreak || 0] : ["—", "—", "—"];
  region.valueYs.forEach((y, index) => drawPosterText(ctx, values[index], region.valuesX, y, 62, { weight: 900, size: 19, minSize: 14, align: "right", color: "#4f2f72" }));
}
function drawMonthlyZodiacCat(ctx, zodiac, box) {
  const record = reportAssetRecord(zodiac.asset);
  if (!record?.loaded) return;
  const image = record.image;
  const source = WEEKLY_CAT_BOUNDS[zodiac.value] || { x: 0, y: 0, width: image.naturalWidth || image.width, height: image.naturalHeight || image.height };
  const visual = WEEKLY_CAT_VISUALS[zodiac.value] || { scale: 1, x: 0, y: 0 };
  const scale = Math.min(box.width / source.width, box.height / source.height) * visual.scale;
  const width = source.width * scale;
  const height = source.height * scale;
  ctx.save();
  ctx.beginPath(); ctx.arc(box.x + box.width / 2, box.y + box.height / 2, Math.min(box.width, box.height) / 2, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(image, source.x, source.y, source.width, source.height, box.x + (box.width - width) / 2 + visual.x, box.y + (box.height - height) / 2 + visual.y, width, height);
  ctx.restore();
}
function drawMonthlyZodiacRing(ctx, report) {
  const { values, winner } = monthlyZodiacStats(report);
  const stats = new Map(values.map((item) => [item.value, item]));
  MONTHLY_LAYOUT.zodiac.slots.forEach((slot) => {
    const zodiac = stats.get(slot.value);
    if (!zodiac) return;
    const winning = winner?.value === zodiac.value;
    if (winning) {
      ctx.save();
      ctx.shadowColor = "rgba(255,225,68,.98)";
      ctx.shadowBlur = 24;
      ctx.fillStyle = "rgba(255,228,80,.18)";
      ctx.beginPath(); ctx.arc(slot.x, slot.y, 31, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffe768"; ctx.stroke();
      ctx.restore();
    }
    drawMonthlyZodiacCat(ctx, zodiac, { x: slot.x - 29, y: slot.y - 30, width: 58, height: 49 });
    drawPosterText(ctx, `${formatReportHours(zodiac.minutes)}h`, slot.x, slot.y + 18, 54, { weight: 900, size: 9.5, minSize: 8, align: "center", color: winning ? "#6b3685" : "#4a2d21" });
    drawPosterText(ctx, `${zodiac.checkins}次`, slot.x, slot.y + 29, 50, { weight: 850, size: 8.8, minSize: 7.5, align: "center", color: winning ? "#6b3685" : "#6d4a31" });
  });
  drawPosterText(ctx, winner ? `时长之冠 · ${winner.label} ${formatReportHours(winner.minutes)}h` : "本月暂无星座训练数据", MONTHLY_LAYOUT.zodiac.centerX, MONTHLY_LAYOUT.zodiac.centerY + 60, 176, { weight: 900, size: 11.5, minSize: 9.5, align: "center", color: "#f6d579" });
}
function drawMonthlyTop3(ctx, report) {
  MONTHLY_LAYOUT.top3.forEach((slot) => {
    const member = report.top3?.[slot.rank - 1] || null;
    ctx.save();
    if (slot.rank === 1) { ctx.shadowColor = "rgba(255,211,74,.85)"; ctx.shadowBlur = 14; }
    drawWeeklyCat(ctx, member, slot.character, slot.rank === 1 ? 1.06 : 1);
    ctx.restore();
    const centerX = slot.x + slot.width / 2;
    drawPosterText(ctx, member?.name || "等待上榜", centerX, slot.nameY, slot.width - 12, { weight: 900, size: slot.rank === 1 ? 15 : 13.5, minSize: 9, align: "center", color: "#ffe7ab" });
    drawPosterText(ctx, member ? `${formatReportHours(member.minutes)} 小时` : "—", centerX, slot.timeY, slot.width - 8, { weight: 900, size: slot.rank === 1 ? 18 : 16, minSize: 12, align: "center", color: "#4a2d21" });
  });
}
function drawMonthlyTrend(ctx, report) {
  const region = MONTHLY_LAYOUT.trend;
  const daily = report.daily || [];
  const values = daily.map((day) => day.minutes / 60);
  const peak = Math.max(0, ...values);
  const scaleMax = Math.max(16, Math.ceil(peak / 4) * 4);
  ctx.save();
  for (let step = 0; step <= 4; step += 1) {
    const y = region.y + region.height - step * region.height / 4;
    ctx.beginPath(); ctx.moveTo(region.x, y); ctx.lineTo(region.x + region.width, y);
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(91,55,112,.18)"; ctx.stroke();
  }
  if (values.length) {
    ctx.beginPath();
    values.forEach((value, index) => {
      const x = region.x + (values.length === 1 ? region.width / 2 : index * region.width / (values.length - 1));
      const y = region.y + region.height - value / scaleMax * (region.height - 7);
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#5a3476"; ctx.lineWidth = 3; ctx.stroke();
    values.forEach((value, index) => {
      if (!value) return;
      const x = region.x + (values.length === 1 ? region.width / 2 : index * region.width / (values.length - 1));
      const y = region.y + region.height - value / scaleMax * (region.height - 7);
      ctx.fillStyle = "#d5a33e"; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    });
  }
  const month = new Date(report.periodStart).getMonth() + 1;
  const tickDays = [1, 6, 11, 16, 21, 26, daily.length || 31];
  tickDays.forEach((day, index) => {
    const x = region.x + index * region.width / (tickDays.length - 1);
    ctx.fillStyle = "rgba(235,205,151,.92)";
    roundedPath(ctx, x - 22, region.y + region.height + 7, 44, 20, 4); ctx.fill();
    drawPosterText(ctx, `${month}/${day}`, x, region.y + region.height + 18, 48, { weight: 800, size: 11.5, minSize: 9.5, align: "center", color: "#5d3e2d" });
  });
  if (peak > 0) {
    const peakIndex = values.indexOf(peak);
    const peakX = region.x + peakIndex * region.width / Math.max(1, values.length - 1);
    const peakY = region.y + region.height - peak / scaleMax * (region.height - 7);
    const labelX = Math.min(region.x + region.width - 55, Math.max(region.x + 55, peakX));
    ctx.fillStyle = "rgba(86,49,113,.94)"; roundedPath(ctx, labelX - 55, Math.max(region.y + 2, peakY - 30), 110, 24, 6); ctx.fill();
    drawPosterText(ctx, `最高 ${formatReportHours(peak * 60)}h（${month}/${daily[peakIndex]?.day || 1}）`, labelX, Math.max(region.y + 14, peakY - 18), 102, { weight: 900, size: 11, minSize: 9, align: "center", color: "#ffe7a0" });
  }
  ctx.restore();
}
function drawMonthlyPaw(ctx, x, y, size, color) {
  ctx.save();
  ctx.font = `${size}px Phosphor`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText("\ue648", x, y);
  ctx.restore();
}
function drawMonthlyDistribution(ctx, report) {
  const groups = [[1, 5], [6, 10], [11, 15], [16, Infinity]];
  const ranking = report.ranking || [];
  const counts = groups.map(([min, max]) => ranking.filter((member) => member.longestStreak >= min && member.longestStreak <= max).length);
  const maxCount = Math.max(1, ...counts);
  counts.forEach((count, index) => {
    const y = MONTHLY_LAYOUT.distribution.y + index * MONTHLY_LAYOUT.distribution.rowGap;
    const paws = count ? Math.max(1, Math.ceil(count / maxCount * 6)) : 0;
    for (let paw = 0; paw < paws; paw += 1) {
      drawMonthlyPaw(ctx, MONTHLY_LAYOUT.distribution.x + 8 + paw * (MONTHLY_LAYOUT.distribution.pawsWidth / 5.6), y, 18, index === 3 ? "#794a9b" : "#69416f");
    }
    ctx.fillStyle = "rgba(235,205,151,.93)"; roundedPath(ctx, 384, y - 12, 38, 24, 5); ctx.fill();
    drawPosterText(ctx, `${count}人`, MONTHLY_LAYOUT.distribution.countX, y, 42, { weight: 900, size: 16, minSize: 13, align: "right", color: "#43291c" });
  });
}
function drawMonthlyCalendar(ctx, report) {
  const region = MONTHLY_LAYOUT.calendar;
  const days = report.daily || [];
  const activeRate = days.length ? days.filter((day) => day.minutes > 0).length / days.length * 100 : 0;
  ctx.fillStyle = "rgba(65,38,91,.97)"; roundedPath(ctx, 750, 1225, 69, 26, 6); ctx.fill();
  drawPosterText(ctx, `${activeRate.toFixed(1)}%`, 784.5, 1238, 62, { weight: 900, size: 13.5, minSize: 11.5, align: "center", color: "#ffe19b" });
  days.slice(0, region.rows * region.columns).forEach((day, index) => {
    if (day.minutes <= 0) return;
    const column = index % region.columns;
    const row = Math.floor(index / region.columns);
    const x = region.x + column * region.cellWidth;
    const y = region.y + row * region.cellHeight;
    ctx.fillStyle = "rgba(103,64,125,.94)";
    roundedPath(ctx, x + 2, y + 2, region.cellWidth - 4, region.cellHeight - 4, 5); ctx.fill();
    drawPosterText(ctx, day.day, x + region.cellWidth / 2, y + 10, region.cellWidth - 6, { weight: 900, size: 11.5, minSize: 9.5, align: "center", color: "#fff2bd" });
    drawMonthlyPaw(ctx, x + region.cellWidth / 2, y + 24, 14, "#f6d491");
  });
}
function drawMonthlyReportPoster(canvas, report) {
  const members = (report.ranking || []).filter((member) => Number(member.minutes) > 0);
  const columns = 5;
  const rows = Math.max(1, Math.ceil(members.length / columns));
  const memberTop = 570;
  const rowStep = 170;
  const posterHeight = Math.max(820, memberTop + rows * rowStep + 96);
  canvas.width = MONTHLY_POSTER_SIZE.width;
  canvas.height = posterHeight;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#f7f2e8"; ctx.fillRect(0, 0, MONTHLY_POSTER_SIZE.width, posterHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.textBaseline = "middle";

  const ink = "#30251f";
  const coral = "#ee745b";
  const coralDark = "#df553d";
  const sage = "#a9bda0";
  const softSage = "#dce8d7";
  const paper = "#fffdf8";
  const month = new Date(report.periodStart).getMonth() + 1;

  // 月报是全员复盘，不使用领奖台、冠军或放大前三名的表达。
  ctx.fillStyle = coral; roundedPath(ctx, 38, 44, 948, 258, 42); ctx.fill();
  ctx.fillStyle = sage;
  ctx.beginPath(); ctx.moveTo(760, 44); ctx.lineTo(944, 44); ctx.arcTo(986, 44, 986, 86, 42); ctx.lineTo(986, 302); ctx.lineTo(816, 302); ctx.closePath(); ctx.fill();
  drawPosterText(ctx, `${month}月训练月报`, 76, 126, 610, { weight: 950, size: 66, minSize: 50, color: ink });
  drawPosterText(ctx, "这个月，谁来过、练多久，都认真记下来。", 80, 210, 650, { weight: 800, size: 25, minSize: 20, color: paper });
  ctx.fillStyle = paper; roundedPath(ctx, 80, 241, 330, 42, 21); ctx.fill();
  drawPosterText(ctx, report.periodLabel, 245, 263, 286, { weight: 900, size: 19, minSize: 16, align: "center", color: coralDark });
  drawWeeklyCat(ctx, members[0], { x: 720, y: 24, width: 245, height: 272 }, 1.02);

  const averageMinutes = report.activeCount ? Math.round(report.totalMinutes / report.activeCount) : 0;
  const activeDays = (report.daily || []).filter((day) => Number(day.minutes) > 0).length;
  const values = [
    [formatReportHours(report.totalMinutes), "总小时"],
    [report.checkinCount || 0, "总打卡"],
    [report.activeCount || 0, "参与成员"],
    [averageMinutes, "人均分钟"],
    [activeDays, "运动天数"],
  ];
  values.forEach(([value, label], index) => {
    const x = 38 + index * 190;
    ctx.fillStyle = index % 2 ? softSage : paper; roundedPath(ctx, x, 330, 174, 138, 25); ctx.fill();
    ctx.strokeStyle = "#c8beb2"; ctx.lineWidth = 2; ctx.stroke();
    drawPosterText(ctx, value, x + 87, 382, 144, { weight: 950, size: 42, minSize: 29, align: "center", color: ink });
    drawPosterText(ctx, label, x + 87, 431, 142, { weight: 800, size: 18, minSize: 15, align: "center", color: "#6f665e" });
  });

  drawPosterText(ctx, `本月运动成员 · ${members.length}人`, 48, 521, 470, { weight: 950, size: 34, minSize: 27, color: ink });
  drawPosterText(ctx, "按训练时长整理，仅用于回顾本月记录", 976, 524, 420, { weight: 750, size: 16, minSize: 13, align: "right", color: "#81776f" });

  if (members.length) {
    members.forEach((member, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const rowCount = Math.min(columns, members.length - row * columns);
      const rowWidth = rowCount * 184 - 10;
      const rowStart = (1024 - rowWidth) / 2;
      const x = rowStart + column * 184;
      const y = memberTop + row * rowStep;
      ctx.fillStyle = index % 2 ? paper : "#f4eadc"; roundedPath(ctx, x, y, 174, 156, 25); ctx.fill();
      ctx.strokeStyle = "#c8beb2"; ctx.lineWidth = 2; ctx.stroke();
      if (index < 3) {
        drawPosterText(ctx, index + 1, x + 19, y + 19, 24, { weight: 900, size: 17, minSize: 15, align: "center", color: coralDark });
      }
      drawWeeklyCat(ctx, member, { x: x + 38, y: y + 2, width: 98, height: 92 }, 1.03);
      const displayName = [...String(member.name || "47群友")].length > 8 ? `${[...String(member.name)].slice(0, 7).join("")}…` : member.name;
      drawPosterText(ctx, displayName, x + 87, y + 105, 148, { weight: 900, size: 16, minSize: 10.5, align: "center", color: ink });
      drawPosterText(ctx, `${formatReportHours(member.minutes)}小时 · ${member.checkins}次`, x + 87, y + 135, 150, { weight: 800, size: 14.5, minSize: 10.5, align: "center", color: "#6f665e" });
    });
  } else {
    drawPosterText(ctx, "这个月还没有训练记录", 512, 670, 700, { weight: 850, size: 32, minSize: 25, align: "center", color: "#8b837b" });
    drawPosterText(ctx, "下一次到场，就从你开始。", 512, 720, 560, { weight: 750, size: 20, minSize: 17, align: "center", color: "#9a9188" });
  }

  drawPosterText(ctx, "这个月的每一次运动，都已经好好记住。", 512, posterHeight - 45, 820, { weight: 850, size: 23, minSize: 19, align: "center", color: "#625a53" });
  ctx.beginPath(); ctx.moveTo(242, posterHeight - 20); ctx.lineTo(782, posterHeight - 20); ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.strokeStyle = coral; ctx.stroke();
}
function drawReportPoster(canvas, report) {
  if (report.reportType === "week") {
    drawWeeklyReportPoster(canvas, report);
    return;
  }
  if (report.reportType === "month") {
    drawMonthlyReportPoster(canvas, report);
    return;
  }
  const baseWidth = 540;
  const layout = reportPosterLayout(report);
  const scale = canvas.width / baseWidth;
  const targetHeight = Math.round(layout.height * scale);
  if (canvas.height !== targetHeight) canvas.height = targetHeight;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, baseWidth, layout.height);
  ctx.fillStyle = "#17396d"; ctx.fillRect(0, 0, baseWidth, layout.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const background = reportAssetRecord(REPORT_BACKGROUNDS[report.reportType] || REPORT_BACKGROUNDS.week);
  if (background?.loaded) ctx.drawImage(background.image, 0, 0, baseWidth, layout.height);
  else {
    ctx.fillStyle = "#e7c98e"; roundedPath(ctx, 34, 40, 472, layout.height - 72, 14); ctx.fill();
  }
  ctx.textBaseline = "middle";
  drawReportTitle(ctx, report);
  drawReportMetrics(ctx, report);
  drawMonthlyStarAndRing(ctx, report);
  drawMonthlyTop3(ctx, report);
  drawMonthlyTrend(ctx, report);
  drawMonthlyDistribution(ctx, report);
  drawMonthlyCalendar(ctx, report);
  drawPosterText(ctx, "每一次打卡，都是成长的足迹！", 270, layout.footerY + 1, 240, { weight: 900, size: 10.5, minSize: 8, align: "center", color: "#43291c" });
}
function paintReportCanvases() {
  const reports = new Map(scheduledReports().map((report) => [report.id, report]));
  document.querySelectorAll("canvas[data-report-canvas]").forEach((canvas) => {
    const report = reports.get(canvas.dataset.reportCanvas);
    if (report) drawReportPoster(canvas, report);
  });
  document.querySelectorAll("img[data-report-image]").forEach((image) => {
    const report = reports.get(image.dataset.reportImage);
    if (!report) return;
    const canvas = document.createElement("canvas");
    canvas.width = report.reportType === "week" ? WEEKLY_POSTER_SIZE.width : MONTHLY_POSTER_SIZE.width;
    canvas.height = report.reportType === "week" ? WEEKLY_POSTER_SIZE.height : MONTHLY_POSTER_SIZE.height;
    drawReportPoster(canvas, report);
    image.src = canvas.toDataURL("image/png");
  });
}
async function saveReportImage(report) {
  await preloadReportAssets(report);
  const canvas = document.createElement("canvas");
  canvas.width = report.reportType === "week" ? WEEKLY_POSTER_SIZE.width : MONTHLY_POSTER_SIZE.width;
  canvas.height = report.reportType === "week" ? WEEKLY_POSTER_SIZE.height : MONTHLY_POSTER_SIZE.height;
  drawReportPoster(canvas, report);
  try {
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `嘎巴47-${report.reportName}-${localDateKey(report.periodStart)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast("报表图片已生成");
  } catch (error) {
    console.error("报表图片生成失败", error);
    showToast("图片生成失败，请截图保存");
  }
}

function reportCard(report) {
  return `<article class="feed-card system-feed-card"><div class="feed-main"><span class="feed-avatar system-avatar">${icon("lightning")}</span><div class="feed-copy"><div class="feed-name-row"><strong>嘎巴47系统</strong><span class="feed-type">${report.reportType === "week" ? "周报" : "月报"}</span></div><p>${escapeHTML(report.reportName)}已生成 · ${escapeHTML(report.periodLabel)}</p><small>${escapeHTML(relativeTime(report.createdAt))}</small></div></div><button class="report-preview" data-action="open-report" data-report-id="${escapeHTML(report.id)}" aria-label="放大查看${escapeHTML(report.reportName)}"><canvas width="540" height="960" data-report-canvas="${escapeHTML(report.id)}"></canvas><span>${icon("arrows-out-simple")} 点击放大查看并保存</span></button></article>`;
}
function reportModal(report) {
  if (!report) return "";
  return `<div class="report-modal-backdrop" role="presentation"><section class="report-modal" role="dialog" aria-modal="true" aria-labelledby="report-modal-title"><header><div><small>${escapeHTML(report.periodLabel)}</small><h2 id="report-modal-title">${escapeHTML(report.reportName)}</h2></div><button class="report-close" data-action="close-report" aria-label="关闭报表">${icon("x")}</button></header><div class="report-canvas-wrap"><img data-report-image="${escapeHTML(report.id)}" alt="${escapeHTML(report.reportName)}高清海报" /></div><div class="report-modal-actions"><p>长按海报可保存；普通浏览器也可点右侧按钮。</p><button data-action="save-report" data-report-id="${escapeHTML(report.id)}">${icon("download-simple")} 保存图片</button></div></section></div>`;
}

function activityCard(item) {
  const own = item.userId === state.user?.id;
  const heart = item.liked ? `<span class="liked-heart" aria-hidden="true">♥</span>` : icon("heart-straight");
  return `<article class="feed-card"><div class="feed-main">${avatarMarkup(item, "feed-avatar")}<div class="feed-copy"><div class="feed-name-row"><strong>${escapeHTML(item.name)}</strong><span class="feed-type">${escapeHTML(displayTrainingType(item))}</span></div><p>${escapeHTML(activitySummary(item))}</p><small>${escapeHTML(relativeTime(item.createdAt))}</small></div><div class="feed-controls"><button class="like-button ${item.liked ? "is-liked" : ""}" data-like="${escapeHTML(item.id)}" aria-label="${item.liked ? "取消点赞" : "点赞"}">${heart}<span>${item.likes}</span></button>${own ? `<button class="edit-button" data-edit-checkin="${escapeHTML(item.id)}" aria-label="编辑这条打卡">${icon("pencil-simple")}</button>` : ""}</div></div>${item.note ? `<p class="feed-note">${escapeHTML(item.note)}</p>` : ""}${item.photo ? `<img class="feed-photo" src="${escapeHTML(item.photo)}" alt="${escapeHTML(item.name)}的训练照片" loading="lazy" />` : ""}</article>`;
}

function pageIntro(title, subtitle = "", { action = "running", eyebrow = "运动搭子社区" } = {}) {
  const profile = catProfileFor(state.user?.id || "47");
  return `<header class="cute-page-intro"><div><small>${escapeHTML(eyebrow)}</small><h1>${escapeHTML(title)}</h1>${subtitle ? `<p>${escapeHTML(subtitle)}</p>` : ""}</div><div class="cute-page-cat">${catCharacter(profile, { action, label: `${title}页面运动猫` })}</div></header>`;
}

function toolShelf() {
  const tools = [
    ["dice", "dice-six", "训练骰子", "今天练什么"],
    ["heart", "heartbeat", "燃脂心率", "找到运动区间"],
    ["bmi", "calculator", "BMI 计算", "了解身体状态"],
  ];
  return `<section class="plaza-toolbox"><div class="section-heading"><div><small>运动小工具</small><h2>需要时，顺手用一下</h2></div><span>5 个</span></div><div class="plaza-tool-grid">${tools.map(([focus, iconName, label, sub]) => `<button class="plaza-tool-item tool-${focus}" data-route="tools" data-tool-focus="${focus}">${icon(iconName)}<span><strong>${label}</strong><small>${sub}</small></span>${icon("caret-right")}</button>`).join("")}<a class="plaza-tool-item tool-coffee" href="https://docs.qq.com/sheet/DZXZ6WXBZc0t0TnZt" target="_blank" rel="noopener noreferrer">${icon("coffee")}<span><strong>咖啡打卡</strong><small>记录今天这一杯</small></span>${icon("arrow-up-right")}</a><a class="plaza-tool-item tool-listen" href="https://guhuding-lang.github.io/menu-slot/j/" target="_blank" rel="noopener noreferrer">${icon("headphones")}<span><strong>随听机</strong><small>随机听点不一样的</small></span>${icon("arrow-up-right")}</a></div></section>`;
}

function homePage() {
  const members = memberStats();
  const me = currentMember(members) || { weeklyCount: 0, monthlyCount: 0, yearlyCount: 0, dates: new Set() };
  const reports = scheduledReports();
  const feedItems = homeFeedItems();
  const latestReports = [
    { report: reports.find((item) => item.reportType === "week"), label: "最近周报", iconName: "calendar-dots" },
    { report: reports.find((item) => item.reportType === "month"), label: "最近月报", iconName: "calendar-star" },
  ].filter((item) => item.report);
  const latestReportButtons = latestReports.map(({ report, label, iconName }) => `<button class="latest-report-button" data-action="open-report" data-report-id="${escapeHTML(report.id)}" aria-label="打开${escapeHTML(label)}：${escapeHTML(report.reportName)}">${icon(iconName)}<span>${escapeHTML(label)}</span>${icon("caret-right")}</button>`).join("");
  const latestReportSection = latestReportButtons ? `<section class="latest-report-grid ${latestReports.length === 1 ? "is-single" : ""}" aria-label="最近报表">${latestReportButtons}</section>` : "";
  return `<main class="page page-home">${connectionNotice()}<section class="home-summary" aria-label="我的训练概览"><div class="home-summary-copy"><small>我的训练进度</small><strong>动一动，就很好</strong></div><div class="home-summary-cat">${catCharacter(catProfileFor(state.user.id), { action: "running", label: "跑步运动猫" })}</div><div class="metric-grid"><div><span>本周次数</span><strong>${me.weeklyCount}<small>次</small></strong></div><div><span>本月次数</span><strong>${me.monthlyCount}<small>次</small></strong></div><div><span>今年次数</span><strong>${me.yearlyCount}<small>次</small></strong></div></div><div class="week-bars">${weekBars(me)}</div></section>${latestReportSection}<section class="feed-section"><div class="section-heading"><div><small>大家最近在练</small><h2>动态</h2></div><span>${feedItems.length ? `${feedItems.length} 条` : "等待第一卡"}</span></div><div class="feed-list">${feedItems.length ? feedItems.map((item) => item.feedKind === "report" ? reportCard(item) : activityCard(item)).join("") : `<div class="empty-state">${icon("barbell")}<strong>还没有训练记录</strong><p>你来打第一卡，这里只展示真实数据。</p><button data-route="checkin">去打卡</button></div>`}</div></section></main>`;
}

function rankingPage() {
  const periods = {
    week: { label: "周榜", context: "本周", minutes: "weeklyMinutes", count: "weeklyCount" },
    month: { label: "月榜", context: "本月", minutes: "monthlyMinutes", count: "monthlyCount" },
    year: { label: "年榜", context: "今年", minutes: "yearlyMinutes", count: "yearlyCount" },
    all: { label: "总榜", context: "累计", minutes: "totalMinutes", count: "totalCount" },
  };
  const period = periods[state.rankingPeriod] || periods.week;
  const members = memberStats()
    .map((member) => ({ ...member, periodMinutes: member[period.minutes] || 0, periodCount: member[period.count] || 0 }))
    .filter((member) => member.periodMinutes > 0)
    .sort((a, b) => b.periodMinutes - a.periodMinutes || b.periodCount - a.periodCount || a.name.localeCompare(b.name, "zh-CN"));
  const myIndex = members.findIndex(isCurrentMember);
  const me = myIndex >= 0 ? members[myIndex] : null;
  const gapToPrevious = myIndex > 0 ? Math.max(0, members[myIndex - 1].periodMinutes - me.periodMinutes) : 0;
  const total = members.reduce((sum, member) => sum + member.periodMinutes, 0);
  const tabs = Object.entries(periods).map(([key, item]) => `<button class="ranking-tab ${state.rankingPeriod === key ? "is-active" : ""}" data-ranking-period="${key}" aria-pressed="${state.rankingPeriod === key}">${item.label}</button>`).join("");
  const chaseMessage = myIndex < 0
    ? `完成一次${period.context}打卡，就会进入${period.label}`
    : myIndex === 0
      ? "你正在领跑，继续把差距拉大"
      : gapToPrevious === 0
        ? "时长已经追平，增加打卡次数可继续上升"
        : `再练 ${gapToPrevious} 分钟，就能追平第 ${myIndex} 名`;
  const gapValue = myIndex < 0 ? "—" : myIndex === 0 ? "榜首" : gapToPrevious;
  const gapUnit = myIndex < 0 ? "未上榜" : myIndex === 0 ? "继续保持" : "分钟";
  return `<main class="page page-ranking">${pageIntro("排行榜", "不卷速度，只记录每一次到场", { action: "bench", eyebrow: "按训练时长排序" })}${connectionNotice()}<nav class="ranking-tabs" aria-label="排行榜周期">${tabs}</nav><section class="rank-hero"><div><span>我的排名</span><strong>${myIndex >= 0 ? `#${myIndex + 1}` : "—"}</strong></div><div><span>我的${period.context}时长</span><strong>${me?.periodMinutes || 0}<small>分钟</small></strong></div><div><span>距上一名</span><strong class="rank-gap-value">${gapValue}<small>${gapUnit}</small></strong></div></section><div class="rank-chase">${icon(myIndex === 0 ? "sparkle" : "arrow-up-right")}<strong>${escapeHTML(chaseMessage)}</strong><span>群内共 ${total} 分钟</span></div><section class="ranking-list">${members.length ? members.map((member, index) => {
    const gap = index === 0 ? null : Math.max(0, members[index - 1].periodMinutes - member.periodMinutes);
    const gapLabel = index === 0 ? "稳居榜首" : gap === 0 ? "同分钟，按次数排序" : `距上一名 ${gap} 分钟`;
    const podium = index < 3 ? `<span class="rank-medal podium-${index + 1}"><b>${index + 1}</b><small>TOP</small></span>` : `<span class="rank-index">${String(index + 1).padStart(2, "0")}</span>`;
    return `<article class="rank-row ${index < 3 ? `is-podium podium-row-${index + 1}` : ""} ${isCurrentMember(member) ? "is-me" : ""}">${podium}${avatarMarkup(member, "rank-avatar")}<div class="rank-copy"><div class="rank-name"><strong>${escapeHTML(member.name)}</strong>${isCurrentMember(member) ? `<span>我</span>` : ""}</div><small>${member.periodCount} 次打卡 · ${gapLabel}</small></div><div class="rank-score"><strong>${member.periodMinutes}</strong><span>分钟</span></div></article>`;
  }).join("") : `<div class="empty-state">${icon("trophy")}<strong>${period.label}还没人上榜</strong><p>完成一次打卡就会出现在这里。</p></div>`}</section></main>`;
}

function memberCatCard(member) {
  const profile = catProfileFor(member);
  const status = memberTodayState(member);
  return `<button class="member-list-row" data-member-id="${escapeHTML(member.id)}" aria-label="查看${escapeHTML(member.name)}的训练信息">${catCharacter(profile, { action: status.action, label: `${member.name}的运动猫` })}<span class="member-cat-copy"><strong>${escapeHTML(member.name)}</strong><small class="cat-status status-${status.kind}">${status.label}</small></span>${icon("caret-right")}</button>`;
}

const PLAZA_SPOTS = [
  [18, 43], [43, 41], [71, 44], [29, 50], [58, 51], [78, 53],
  [15, 59], [41, 58], [68, 61], [25, 67], [53, 68], [77, 67],
  [16, 75], [39, 77], [67, 76], [27, 84], [54, 83], [77, 84],
  [20, 88], [46, 87], [72, 88], [10, 66], [86, 70], [48, 47],
];

function plazaMotion(member, index, count) {
  const [baseX, baseY] = PLAZA_SPOTS[index % PLAZA_SPOTS.length];
  const hash = stableIndex(`${member.id}:${member.name}`, 100003);
  const layer = Math.floor(index / PLAZA_SPOTS.length);
  const x = Math.max(8, Math.min(88, baseX + ((hash % 7) - 3) + (layer % 2 ? 3 : -2)));
  const y = Math.max(41, Math.min(89, baseY + ((Math.floor(hash / 7) % 7) - 3)));
  const dx1 = (hash % 17) - 8;
  const dy1 = (Math.floor(hash / 17) % 15) - 7;
  const dx2 = (Math.floor(hash / 31) % 19) - 9;
  const dy2 = (Math.floor(hash / 53) % 17) - 8;
  const duration = 13 + (hash % 9);
  const delay = -(hash % 12);
  const size = 15;
  return `--x:${x}%;--y:${y}%;--dx1:${dx1}px;--dy1:${dy1}px;--dx2:${dx2}px;--dy2:${dy2}px;--wander-duration:${duration}s;--wander-delay:${delay}s;--cat-size:${size}%;--depth:${100 + Math.round(y)}`;
}

function catStateVisual(profile, status, { label = "嘎巴47运动猫", detail = false } = {}) {
  const bodyState = status?.effect?.key || "normal";
  const props = bodyState === "normal" ? "" : `<span class="cat-state-prop cat-state-prop-back" aria-hidden="true"></span><span class="cat-state-prop cat-state-prop-front" aria-hidden="true"></span>`;
  return `<span class="cat-state-visual state-${bodyState}${detail ? " is-detail" : ""}">${props}<span class="cat-state-character">${catCharacter(profile, { label })}</span></span>`;
}

function plazaCatCard(member, index, count) {
  const profile = catProfileFor(member);
  const weeklyCrown = member.weeklyCount > 0 ? `<span class="weekly-crown" aria-label="本周已打卡">${icon("crown")}</span>` : "";
  return `<button class="plaza-cat" style="${plazaMotion(member, index, count)}" data-member-id="${escapeHTML(member.id)}" aria-label="查看${escapeHTML(member.name)}的训练信息${member.weeklyCount > 0 ? "，本周已打卡" : ""}"><span class="plaza-cat-motion">${weeklyCrown}<span class="plaza-cat-sprite">${catCharacter(profile, { label: `${member.name}的星座猫` })}</span><strong class="plaza-cat-name">${escapeHTML(member.name)}</strong></span></button>`;
}
function memberDetailModal() {
  const member = memberStats().find((item) => item.id === state.memberModal);
  if (!member) return "";
  const profile = catProfileFor(member);
  const status = memberTodayState(member);
  const title = selectedTitleFor(member, profile);
  const rows = memberRows(member);
  const periods = [
    ["累计", member.totalMinutes, member.totalCount],
    ["今年", member.yearlyMinutes, member.yearlyCount],
    ["本月", member.monthlyMinutes, member.monthlyCount],
    ["本周", member.weeklyMinutes, member.weeklyCount],
  ].map(([label, minutes, count]) => `<article class="member-period-card"><span>${label}</span><strong>${formatReportHours(minutes)}<small>小时</small></strong><em>${count} 次训练</em></article>`).join("");
  return `<div class="modal-backdrop member-backdrop" role="presentation"><section class="modal-sheet member-sheet" role="dialog" aria-modal="true" aria-labelledby="member-title"><button class="member-close" data-action="close-member" aria-label="关闭">${icon("x")}</button><div class="member-sheet-head"><div class="member-detail-cat">${catStateVisual(profile, status, { label: `${member.name}的猫咪`, detail: true })}<span class="cat-status status-${status.kind}">${status.label}</span></div><div class="member-detail-copy"><small>群友训练档案</small><h2 id="member-title">${escapeHTML(member.name)}</h2>${title ? `<p class="member-title-badge">${icon("seal-check")} ${escapeHTML(title)}</p>` : ""}</div></div><div class="member-period-grid" aria-label="训练时长与次数">${periods}</div><div class="member-insights"><div class="member-insight"><i>${icon("calendar-check")}</i><span><small>首次打卡时间</small><strong>${escapeHTML(memberFirstCheckin(rows))}</strong></span></div><div class="member-insight"><i>${icon("barbell")}</i><span><small>最喜欢训练</small><strong>${escapeHTML(memberFavoriteTraining(rows))}</strong></span></div><div class="member-insight"><i>${icon("fire")}</i><span><small>当前连续打卡</small><strong>${member.streak} 天</strong></span></div></div><p class="member-detail-status">${status.effect ? icon(status.effect.icon) : ""}${escapeHTML(status.message)}</p></section></div>`;
}
function plazaPage() {
  const members = memberStats();
  const today = members.filter((member) => memberTodayState(member).rows.length > 0);
  const thisWeek = members.filter((member) => !memberTodayState(member).rows.length && member.weeklyCount > 0);
  const resting = members.filter((member) => member.weeklyCount === 0);
  const group = (title, subtitle, rows, tone) => `<section class="plaza-group plaza-group-${tone}"><div class="plaza-group-head"><div><h2>${title}</h2><p>${subtitle}</p></div><span>${rows.length} 只</span></div>${rows.length ? `<div class="plaza-member-grid">${rows.slice(0, state.showAllMembers ? rows.length : 6).map((member) => { const status = memberTodayState(member); const action = tone === "rest" ? "rest" : status.action; return `<button class="plaza-member-tile" data-member-id="${escapeHTML(member.id)}"><span class="plaza-member-cat">${catCharacter(catProfileFor(member), { action, label: `${member.name}的运动猫` })}</span><strong>${escapeHTML(member.name)}</strong><small>${tone === "today" ? `${status.minutes} 分钟` : tone === "week" ? `${member.weeklyCount} 次训练` : "慢慢恢复"}</small></button>`; }).join("")}</div>` : `<p class="plaza-group-empty">这里暂时没有猫咪</p>`}</section>`;
  return `<main class="page page-plaza">${pageIntro("运动广场", "看看大家今天动到哪一步", { action: "basketball", eyebrow: "47 只猫的运动现场" })}${connectionNotice()}${toolShelf()}<section class="plaza-status-summary"><span><i></i>今天练过 ${today.length}</span><span><i></i>本周练过 ${thisWeek.length}</span><span><i></i>休息中 ${resting.length}</span></section>${group("今天练过", "今天已经完成训练", today, "today")}${group("本周练过", "这周有好好照顾身体", thisWeek, "week")}${group("休息中", "恢复也是训练的一部分", resting, "rest")}<button class="view-members-button" data-action="toggle-member-list">${icon(state.showAllMembers ? "caret-up" : "dots-three")}<span>${state.showAllMembers ? "收起部分成员" : "展开全部成员"}</span></button></main>`;
}

function catEditorPanel(member, profile) {
  if (!state.catEditor.open) return "";
  const draft = normalizeCatProfile(state.catEditor.draft || profile, state.user.id);
  const selected = catProfileDescriptor(draft);
  const options = CAT_FUR_OPTIONS.map((item) => `<button class="zodiac-choice ${draft.furType === item.value ? "is-selected" : ""}" data-cat-field="furType" data-cat-value="${item.value}" aria-pressed="${draft.furType === item.value}"><img src="${item.asset}" alt="" loading="lazy" decoding="async" /><span><strong>${item.label}</strong><small>${item.breed}</small></span></button>`).join("");
  return `<section class="cat-editor"><div class="cat-editor-preview">${catCharacter(draft, { label: "运动猫形象预览" })}<div><span>当前选择</span><strong>${selected.label} · ${selected.breed}</strong><small>保存后会同步成为全站头像</small></div></div><section class="cat-option-group"><h3>选择你的运动猫</h3><div class="zodiac-choice-grid">${options}</div></section>${state.catEditor.status ? `<p class="cat-save-status">${escapeHTML(state.catEditor.status)}</p>` : ""}<div class="cat-editor-actions"><button class="secondary-button" data-action="close-cat-editor">取消</button><button class="primary-button" data-action="save-cat" ${state.catEditor.saving ? "disabled" : ""}>${state.catEditor.saving ? "正在保存…" : "保存形象"}</button></div></section>`;
}
function catDenPage() {
  const members = memberStats();
  const me = currentMember(members) || { id: state.user.id, name: state.user.name, profileIds: new Set([state.user.id]), monthlyCount: 0, totalMinutes: 0, streak: 0, totalCount: 0, createdAt: new Date().toISOString() };
  const profile = catProfileFor(me);
  const today = memberTodayState(me);
  const unlocked = unlockedFor(me);
  const title = selectedTitleFor(me, profile);
  return `<main class="page page-catden"><header class="feature-heading"><span class="feature-kicker">猫窝</span><h1>我的猫窝</h1><p>今天你的猫是什么状态？</p></header>${connectionNotice()}<section class="catden-hero"><div class="catden-label"><span>${escapeHTML(state.user.name)}</span>${title ? `<strong>${icon("seal-check")} ${escapeHTML(title)}</strong>` : ""}</div><div class="catden-character">${catCharacter(profile, { action: today.action, label: `${state.user.name}的猫咪` })}</div><p>${escapeHTML(today.message)}</p><div class="catden-metrics"><div><span>本月</span><strong>${me.monthlyCount}<small>次</small></strong></div><div><span>累计</span><strong>${formatReportHours(me.totalMinutes)}<small>小时</small></strong></div><div><span>连续</span><strong>${me.streak}<small>天</small></strong></div></div><button class="cat-change-button" data-action="open-cat-editor">${icon("t-shirt")} 换装</button></section>${catEditorPanel(me, profile)}<section class="catden-section"><div class="section-heading"><h2>我的称号</h2><span>${unlocked.titles.length} / ${CAT_TITLES.length} 已解锁</span></div><div class="current-title-card"><span>${icon("seal-check")}</span><div><small>当前展示</small><strong>${escapeHTML(title || "还没有选择称号")}</strong></div><button data-action="open-cat-editor">选择</button></div></section><section class="catden-section"><div class="section-heading"><h2>猫猫成就</h2><span>${unlocked.achievements.length} / ${CAT_ACHIEVEMENTS.length}</span></div><div class="achievement-grid">${CAT_ACHIEVEMENTS.map((item) => { const earned = unlocked.achievements.some((achievement) => achievement.id === item.id); return `<button class="achievement-card ${earned ? "is-earned" : ""}" data-achievement-rule="${escapeHTML(item.rule)}"><span>${icon(item.icon)}</span><strong>${item.label}</strong><small>${earned ? "已获得" : "未获得"}</small></button>`; }).join("")}</div></section></main>`;
}

function toolsPage() {
  const result = state.tools.diceIndex === null ? "等你掷骰子" : diceExercises[state.tools.diceIndex];
  const focus = state.tools.focus || "dice";
  const back = `<header class="tool-detail-header"><button class="icon-button" data-route="plaza" aria-label="返回运动广场">${icon("arrow-left")}</button><div><small>运动小工具</small><h1>${focus === "dice" ? "训练骰子" : focus === "heart" ? "燃脂心率" : "BMI 计算"}</h1></div><span></span></header>`;
  if (focus === "heart") return `<main class="page page-tools page-tool-heart">${back}<section class="tool-hero tool-hero-heart"><div><small>找到舒服又有效的节奏</small><h2>你的燃脂心率</h2><p>输入年龄，估算运动时适合维持的心率区间。</p></div><div class="tool-hero-cat">${catCharacter(catProfileFor(state.user.id), { action: "running", label: "跑步运动猫" })}</div></section><section class="tool-workbench"><label class="tool-field"><span>你的年龄</span><span class="input-with-unit"><input id="age-input" type="number" min="12" max="100" inputmode="numeric" placeholder="例如 30" /><em>岁</em></span></label><button class="calculate-button tool-main-button" data-action="calculate-heart">帮我计算</button><div class="tool-output heart-output" id="heart-output" aria-live="polite"><span>参考燃脂心率</span><strong>—</strong><small>次 / 分钟</small></div><div class="heart-zone-note"><span>轻松热身</span><i></i><span>推荐燃脂区间</span><i></i><span>高强度</span></div><p class="tool-formula">采用日常估算公式：（220 − 年龄）× 60%～70%。结果仅作运动参考。</p></section></main>`;
  if (focus === "bmi") return `<main class="page page-tools page-tool-bmi">${back}<section class="tool-hero tool-hero-bmi"><div><small>了解当下，不评判身体</small><h2>身体状态小测</h2><p>输入身高与体重，快速计算 BMI 参考值。</p></div><div class="tool-hero-cat">${catCharacter(catProfileFor(state.user.id), { action: "meal", label: "健康饮食运动猫" })}</div></section><section class="tool-workbench"><div class="bmi-fields"><label class="tool-field"><span>身高</span><span class="input-with-unit"><input id="height-input" type="number" min="100" max="230" inputmode="decimal" placeholder="170" /><em>cm</em></span></label><label class="tool-field"><span>体重</span><span class="input-with-unit"><input id="weight-input" type="number" min="25" max="300" step="0.1" inputmode="decimal" placeholder="65" /><em>kg</em></span></label></div><button class="calculate-button tool-main-button" data-action="calculate-bmi">计算 BMI</button><div class="tool-output bmi-output" id="bmi-output" aria-live="polite"><span>你的 BMI</span><strong>—</strong><small>等待计算</small></div><div class="bmi-scale"><span>偏低</span><span>正常</span><span>超重</span><span>肥胖</span></div><p class="tool-formula">BMI ＝ 体重（kg）÷ 身高²（m²）。它不是健康诊断，也不能替代专业建议。</p></section></main>`;
  return `<main class="page page-tools page-tool-dice">${back}<section class="tool-hero tool-hero-dice"><div><small>选择困难交给猫</small><h2>今天练什么？</h2><p>六个常见部位，随机帮你做个轻松决定。</p></div><div class="tool-hero-cat">${catCharacter(catProfileFor(state.user.id), { action: "flex", label: "力量运动猫" })}</div></section><section class="tool-workbench"><div class="dice-choice-grid">${diceExercises.map((exercise, index) => `<span class="${state.tools.diceIndex === index ? "is-picked" : ""}">${exercise}</span>`).join("")}</div><div class="dice-result" aria-live="polite"><span>今天练</span><strong>${escapeHTML(result)}</strong></div><button class="tool-action tool-main-button" data-action="roll-dice" ${state.tools.diceRolling ? "disabled" : ""}>${icon("dice-six")}<span>${state.tools.diceRolling ? "正在摇一摇…" : "摇一次"}</span>${icon("arrow-clockwise")}</button><p class="tool-formula">结果只是一个小建议；身体不舒服时，休息也是正确答案。</p></section></main>`;
}

function integratedToolsPage() {
  return toolsPage();
}

function profileEditorModal() {
  const form = state.profileEditor;
  const preview = form.removeAvatar ? "" : (form.avatarUrl || state.user?.avatarUrl || "");
  return `<div class="modal-backdrop" role="presentation"><section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title"><div class="modal-head"><h2 id="profile-editor-title">编辑资料</h2><button class="icon-button" data-action="close-profile-editor" aria-label="关闭">${icon("x")}</button></div><label class="avatar-picker">${preview ? `<span class="profile-avatar has-image"><img src="${escapeHTML(preview)}" alt="头像预览" /></span>` : `<span class="profile-avatar">${escapeHTML(initials(form.name))}</span>`}<span>选择新头像</span><input id="avatar-input" type="file" accept="image/*" /></label>${(state.user?.avatarUrl || form.avatarUrl) && !form.removeAvatar ? `<button class="text-button danger" data-action="remove-avatar">移除头像</button>` : ""}<label class="field-label"><span>昵称</span><input id="profile-name-input" maxlength="20" value="${escapeHTML(form.name)}" autocomplete="nickname" /></label>${form.status ? `<p class="form-status">${escapeHTML(form.status)}</p>` : ""}<button class="primary-button" data-action="save-profile" ${form.saving ? "disabled" : ""}>${form.saving ? "正在保存…" : "保存修改"}</button></section></div>`;
}

function profilePage() {
  const members = memberStats();
  const me = currentMember(members) || { monthlyCount: 0, monthlyMinutes: 0, streak: 0, dates: new Set() };
  const now = new Date();
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const offset = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7;
  const cells = Math.ceil((offset + days) / 7) * 7;
  return `<main class="page">${header("我的")}<section class="profile-card"><div class="profile-head">${avatarMarkup(state.user, "profile-avatar")}<div class="profile-copy"><h1>${escapeHTML(state.user?.name)}</h1><p>每一次坚持，都算你的。</p></div><button class="outline-button" data-action="open-profile-editor">编辑资料</button></div><div class="profile-metrics"><div><span>连续</span><strong>${me.streak}<small>天</small></strong></div><div><span>本月</span><strong>${me.monthlyCount}<small>次</small></strong></div><div><span>本月</span><strong>${me.monthlyMinutes}<small>分钟</small></strong></div></div><div class="calendar-panel"><div class="section-heading"><h2>${now.getMonth() + 1}月训练日历</h2><span>${me.monthlyCount} 次</span></div><div class="weekdays">${["一", "二", "三", "四", "五", "六", "日"].map((day) => `<span>${day}</span>`).join("")}</div><div class="training-calendar">${Array.from({ length: cells }, (_, i) => { const day = i - offset + 1; const key = day > 0 && day <= days ? localDateKey(new Date(now.getFullYear(), now.getMonth(), day)) : ""; return `<span class="${key && me.dates?.has(key) ? "trained" : ""}">${day > 0 && day <= days ? day : ""}</span>`; }).join("")}</div></div></section>${connectionNotice()}<section class="settings-list"><button class="action-row" data-action="open-profile-editor">${icon("user-circle")}<span>修改昵称和头像</span>${icon("caret-right")}</button><button class="action-row" data-action="retry">${icon("cloud-check")}<span>数据连接</span><small>${state.connection === "ready" || state.connection === "preview" ? "云端正常" : "点击重试"}</small></button><button class="action-row" data-route="checkin">${icon("calendar-plus")}<span>补一条训练记录</span>${icon("caret-right")}</button></section></main>${state.profileEditor.open ? profileEditorModal() : ""}`;
}

function nicknameEditorModal() {
  const form = state.profileEditor;
  return `<div class="modal-backdrop" role="presentation"><section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title"><div class="modal-head"><h2 id="profile-editor-title">修改昵称</h2><button class="icon-button" data-action="close-profile-editor" aria-label="关闭">${icon("x")}</button></div><p class="nickname-editor-note">运动猫会根据你的账号生成，并在全站保持一致。</p><label class="field-label"><span>昵称</span><input id="profile-name-input" maxlength="20" value="${escapeHTML(form.name)}" autocomplete="nickname" /></label>${form.status ? `<p class="form-status">${escapeHTML(form.status)}</p>` : ""}<button class="primary-button" data-action="save-profile" ${form.saving ? "disabled" : ""}>${form.saving ? "正在保存…" : "保存昵称"}</button></section></div>`;
}

function memberCheckinsFor(member) {
  return memberRows(member).filter((row) => !Number.isNaN(new Date(row.createdAt).getTime()));
}

function profileCalendarContent(member, mode) {
  const now = new Date();
  const dates = member?.dates || new Set();
  const weekdays = `<div class="weekdays">${["一", "二", "三", "四", "五", "六", "日"].map((day) => `<span>${day}</span>`).join("")}</div>`;
  if (mode === "week") {
    const monday = startOfWeek(now);
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(monday, index);
      const key = localDateKey(date);
      return `<div class="week-calendar-day ${dates.has(key) ? "trained" : ""} ${key === localDateKey(now) ? "is-today" : ""}"><span>${["一", "二", "三", "四", "五", "六", "日"][index]}</span><strong>${date.getDate()}</strong><i>${dates.has(key) ? icon("check") : ""}</i></div>`;
    }).join("");
    return `<div class="week-calendar">${days}</div>`;
  }
  if (mode === "year") {
    return `<div class="year-calendar">${Array.from({ length: 12 }, (_, month) => { const days = new Date(now.getFullYear(), month + 1, 0).getDate(); const active = Array.from({ length: days }, (_, index) => dates.has(localDateKey(new Date(now.getFullYear(), month, index + 1)))); const count = active.filter(Boolean).length; return `<section class="year-month"><header><strong>${month + 1}月</strong><span>${count}次</span></header><div>${active.map((trained, index) => `<i class="${trained ? "trained" : ""}" title="${month + 1}月${index + 1}日"></i>`).join("")}</div></section>`; }).join("")}</div>`;
  }
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const offset = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7;
  const cells = Math.ceil((offset + days) / 7) * 7;
  const calendar = Array.from({ length: cells }, (_, index) => { const day = index - offset + 1; const key = day > 0 && day <= days ? localDateKey(new Date(now.getFullYear(), now.getMonth(), day)) : ""; return `<span class="${key && dates.has(key) ? "trained" : ""} ${key === localDateKey(now) ? "is-today" : ""}">${day > 0 && day <= days ? day : ""}</span>`; }).join("");
  return `${weekdays}<div class="training-calendar">${calendar}</div>`;
}

function profilePeriodStats(member, mode) {
  if (mode === "week") return { count: member.weeklyCount || 0, minutes: member.weeklyMinutes || 0, label: "周度" };
  if (mode === "year") return { count: member.yearlyCount || 0, minutes: member.yearlyMinutes || 0, label: "年度" };
  return { count: member.monthlyCount || 0, minutes: member.monthlyMinutes || 0, label: "月度" };
}

function profilePosterModal(member) {
  const modeLabel = { week: "周度", month: "月度", year: "年度" }[state.profileCalendarMode] || "月度";
  return `<div class="report-modal-backdrop" role="presentation"><section class="report-modal profile-poster-modal" role="dialog" aria-modal="true" aria-labelledby="profile-poster-title"><header><div><small>朋友圈分享海报</small><h2 id="profile-poster-title">我的${modeLabel}训练记录</h2></div><button class="report-close" data-action="close-profile-poster" aria-label="关闭海报">${icon("x")}</button></header><div class="report-canvas-wrap"><canvas width="1080" height="1440" data-profile-poster></canvas></div><div class="report-modal-actions"><p>长按海报或点击保存，即可发到朋友圈。</p><button data-action="save-profile-poster">${icon("download-simple")} 保存图片</button></div></section></div>`;
}

function drawProfileSharePoster(canvas, member) {
  const mode = state.profileCalendarMode;
  const stats = profilePeriodStats(member, mode);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  canvas.width = 1080; canvas.height = 1440;
  ctx.fillStyle = "#f7f2e8"; ctx.fillRect(0, 0, 1080, 1440);
  ctx.fillStyle = "#df765e"; roundedPath(ctx, 56, 54, 968, 360, 54); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.beginPath(); ctx.arc(900, 118, 170, 0, Math.PI * 2); ctx.fill();
  ctx.textBaseline = "middle";
  drawPosterText(ctx, `${stats.label}训练手账`, 104, 126, 540, { weight: 900, size: 62, minSize: 48, color: "#2f2924" });
  drawPosterText(ctx, state.user.name, 104, 204, 500, { weight: 900, size: 38, minSize: 26, color: "#fff9ed" });
  drawPosterText(ctx, "动一动，就很好", 104, 264, 500, { weight: 700, size: 28, minSize: 22, color: "#fff9ed" });
  const descriptor = catProfileDescriptor(catProfileFor(member));
  const record = reportAssetRecord(descriptor.asset);
  if (record?.loaded) ctx.drawImage(record.image, 650, 42, 340, 340);
  const cards = [[stats.count, "次打卡"], [formatReportHours(stats.minutes), "小时训练"], [member.streak || 0, "天连续"]];
  cards.forEach(([value, label], index) => { const x = 56 + index * 330; ctx.fillStyle = "#fffdf8"; roundedPath(ctx, x, 454, 308, 180, 34); ctx.fill(); ctx.strokeStyle = "#302b26"; ctx.lineWidth = 4; ctx.stroke(); drawPosterText(ctx, value, x + 154, 520, 250, { weight: 900, size: 62, minSize: 44, align: "center", color: "#302b26" }); drawPosterText(ctx, label, x + 154, 585, 250, { weight: 700, size: 25, align: "center", color: "#766e66" }); });
  ctx.fillStyle = "#fffdf8"; roundedPath(ctx, 56, 680, 968, 590, 44); ctx.fill(); ctx.strokeStyle = "#302b26"; ctx.lineWidth = 4; ctx.stroke();
  drawPosterText(ctx, `${stats.label}打卡足迹`, 102, 744, 500, { weight: 900, size: 38, minSize: 30, color: "#302b26" });
  const rows = memberCheckinsFor(member).filter((row) => { const date = new Date(row.createdAt); const now = new Date(); if (mode === "week") return date >= startOfWeek(now); if (mode === "year") return date.getFullYear() === now.getFullYear(); return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); }).slice(0, 10);
  if (rows.length) rows.forEach((row, index) => { const y = 816 + index * 40; ctx.fillStyle = index % 2 ? "#f4eadc" : "#edf0e4"; roundedPath(ctx, 96, y - 18, 888, 34, 12); ctx.fill(); drawPosterText(ctx, `${displayDate(row.createdAt)}  ${activitySummary(row)}`, 118, y, 820, { weight: 700, size: 20, minSize: 16, color: "#514b45" }); });
  else drawPosterText(ctx, "这一段还没有训练记录，下一次从轻松动一动开始。", 540, 950, 800, { weight: 700, size: 27, minSize: 22, align: "center", color: "#8b837b" });
  drawPosterText(ctx, "GABA 47 · 和一群猫一起慢慢练", 540, 1350, 880, { weight: 800, size: 24, minSize: 20, align: "center", color: "#6c655e" });
}

function paintProfilePoster() {
  const canvas = document.querySelector("canvas[data-profile-poster]");
  if (!canvas) return;
  const member = currentMember(memberStats());
  if (!member) return;
  drawProfileSharePoster(canvas, member);
}

async function saveProfilePoster(member) {
  const descriptor = catProfileDescriptor(catProfileFor(member));
  const record = reportAssetRecord(descriptor.asset);
  if (record?.promise) await record.promise;
  const canvas = document.createElement("canvas");
  drawProfileSharePoster(canvas, member);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `嘎巴47-${state.profileCalendarMode}-训练海报-${localDateKey()}.png`;
  link.click();
}

function integratedProfilePage() {
  const members = memberStats();
  const me = currentMember(members) || { id: state.user.id, name: state.user.name, nameKey: displayNameKey(state.user.name), profileIds: new Set([state.user.id]), monthlyCount: 0, monthlyMinutes: 0, yearlyCount: 0, yearlyMinutes: 0, totalMinutes: 0, weeklyCount: 0, weeklyMinutes: 0, streak: 0, dates: new Set(), createdAt: new Date().toISOString() };
  const profile = catProfileFor(me);
  const descriptor = catProfileDescriptor(profile);
  const mode = state.profileCalendarMode;
  const stats = profilePeriodStats(me, mode);
  const tabs = [["week", "周"], ["month", "月"], ["year", "年"]].map(([key, label]) => `<button class="calendar-mode-tab ${mode === key ? "is-active" : ""}" data-calendar-mode="${key}" aria-pressed="${mode === key}">${label}</button>`).join("");
  return `<main class="page page-profile"><section class="profile-cute-hero"><div class="profile-cute-copy"><small>${descriptor.label}</small><h1>${escapeHTML(state.user.name)}</h1><p>慢慢练，也是在认真生活。</p><div class="profile-cute-actions"><button data-action="open-profile-editor">${icon("pencil-simple")} 修改昵称</button><button data-action="open-cat-editor">${icon("arrows-clockwise")} 更换猫咪</button></div></div><div class="profile-cute-cat">${catCharacter(profile, { label: `${state.user.name}的运动猫` })}</div></section>${catEditorPanel(me, profile)}<section class="profile-metrics"><div><span>连续</span><strong>${me.streak}<small>天</small></strong></div><div><span>累计</span><strong>${me.totalCount || 0}<small>次</small></strong></div><div><span>累计</span><strong>${formatReportHours(me.totalMinutes)}<small>小时</small></strong></div></section>${connectionNotice()}<section class="calendar-journal"><div class="calendar-journal-head"><div><small>TRAINING JOURNAL</small><h2>${stats.label}打卡日历</h2><p>${stats.count} 次 · ${formatReportHours(stats.minutes)} 小时</p></div><div class="calendar-mode-tabs" aria-label="切换日历范围">${tabs}</div></div>${profileCalendarContent(me, mode)}<button class="poster-button" data-action="open-profile-poster">${icon("image-square")}<span>生成朋友圈海报</span>${icon("arrow-right")}</button></section><section class="settings-list"><button class="action-row" data-action="open-recovery-settings">${icon("key")}<span>身份恢复码</span><small>换设备找回</small></button><button class="action-row" data-action="retry">${icon("cloud-check")}<span>数据连接</span><small>${state.connection === "ready" || state.connection === "preview" ? "云端正常" : "点击重试"}</small></button><button class="action-row" data-route="checkin">${icon("calendar-plus")}<span>补一条训练记录</span>${icon("caret-right")}</button></section></main>${state.profileEditor.open ? nicknameEditorModal() : ""}${state.profilePosterOpen ? profilePosterModal(me) : ""}`;
}

function deleteDialog() {
  return `<div class="modal-backdrop" role="presentation"><section class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><span class="danger-icon">${icon("trash")}</span><h2 id="delete-title">删除这条打卡？</h2><p>删除后无法恢复，点赞也会一起移除。</p><div class="confirm-actions"><button class="secondary-button" data-action="cancel-delete">取消</button><button class="danger-button" data-action="confirm-delete">确认删除</button></div></section></div>`;
}

function checkinPage() {
  const form = state.checkinForm;
  const recentDates = recentDateOptions();
  const trainingSelector = trainingOptions.map(([option, iconName]) => `<button class="type-button ${form.parts.includes(option) ? "is-selected" : ""}" data-part="${option}" aria-pressed="${form.parts.includes(option)}">${icon(iconName)}<span>${option}</span></button>`).join("");
  const selected = form.parts[0] || "胸";
  const action = /跑步|椭圆机/.test(selected) ? "running" : /爬楼|爬坡/.test(selected) ? "stairs" : /滑冰/.test(selected) ? "skating" : /篮球/.test(selected) ? "basketball" : /跳操/.test(selected) ? "aerobics" : /拉伸/.test(selected) ? "yoga" : "flex";
  return `<main class="page page-checkin"><header class="edit-header"><button class="icon-button" data-action="close-checkin" aria-label="返回">${icon("arrow-left")}</button><h1>${form.editing ? "编辑打卡" : "今天练什么"}</h1>${form.editing ? `<button class="delete-link" data-action="ask-delete">删除</button>` : `<span></span>`}</header>${connectionNotice()}<section class="checkin-mini-hero"><div><small>${form.date === localDateKey() ? "TODAY" : "补记训练"}</small><strong>${form.parts.length ? form.parts.join(" + ") : "先选一项运动"}</strong><p>${form.duration} 分钟 · 做完就很棒</p></div><div>${catCharacter(catProfileFor(state.user.id), { action, label: "今日训练运动猫" })}</div></section><section class="editor-card"><div class="form-section date-section"><div class="form-section-title"><h2>1. 训练日期</h2><span>支持近一周补打卡</span></div><div class="date-picker">${recentDates.map((item) => `<button class="date-button ${form.date === item.key ? "is-selected" : ""}" data-date="${item.key}" aria-pressed="${form.date === item.key}"><strong>${item.day}</strong><span>${item.label}</span></button>`).join("")}</div></div><section class="form-section"><div class="form-section-title"><h2>2. 训练内容 <small>可多选</small></h2><span>力量、有氧可以一起选</span></div><div class="type-grid training-grid">${trainingSelector}</div></section><section class="form-section"><h2>3. 训练时长</h2><div class="duration-stepper"><button data-duration="-5" aria-label="减少5分钟">${icon("minus")}</button><strong>${form.duration}<span>分钟</span></strong><button data-duration="5" aria-label="增加5分钟">${icon("plus")}</button></div></section><section class="form-section"><h2>4. 训练照片 <small>选填</small></h2><label class="photo-upload">${form.photoUrl && !form.removePhoto ? `<img class="photo-preview" src="${escapeHTML(form.photoUrl)}" alt="训练照片预览" />` : `${icon("camera")}<strong>添加训练照</strong><span>自动压缩后上传</span>`}<input id="photo-input" type="file" accept="image/*" /></label>${form.photoUrl && !form.removePhoto ? `<button class="text-button danger" data-action="remove-checkin-photo">移除照片</button>` : ""}${form.uploadStatus ? `<p class="form-status">${escapeHTML(form.uploadStatus)}</p>` : ""}</section><section class="form-section"><h2>5. 训练感受 <small>选填</small></h2><textarea id="note-input" maxlength="300" placeholder="写一句真实感受，不写也可以">${escapeHTML(form.note)}</textarea></section><button class="primary-button" data-action="submit-checkin" ${form.submitting || (state.connection !== "ready" && state.connection !== "preview") ? "disabled" : ""}>${form.submitting ? "正在保存…" : form.editing ? "保存修改" : "完成打卡"}</button><p class="privacy-note">${icon("lock-simple")} 仅47群成员可见</p></section></main>${state.deleteConfirm ? deleteDialog() : ""}`;
}

function recoveryForm() {
  return `<form class="join-form recovery-form" id="recovery-form"><h2>找回旧账号</h2><p>有专属恢复码？输入一次即可恢复原有打卡、照片和运动猫。不需要邀请码。</p><label><span>专属恢复码</span><input name="recovery" type="password" placeholder="输入你的恢复码" maxlength="64" autocomplete="off" autocapitalize="characters" spellcheck="false" required /></label>${state.recoveryError ? `<p class="form-error">${escapeHTML(state.recoveryError)}</p>` : ""}<button class="secondary-button" type="submit">找回我的账号 ${icon("key")}</button><small>没有恢复码？请联系管理员，勿重复注册相同昵称。</small></form>`;
}
function recoverySettingsModal() {
  const r = state.recoverySettings;
  if (!r.open) return "";
  const code = r.code ? r.code.match(/.{1,4}/g).join("-") : "";
  return `<div class="modal-backdrop"><section class="confirm-dialog recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="recovery-title">${icon("key")}<h2 id="recovery-title">身份恢复码</h2><p>换手机、微信清理缓存后，用它恢复自己的账号。请妥善保管，不要发到群里。</p>${code ? `<div class="recovery-secret" role="status"><strong>${escapeHTML(code)}</strong><small>仅本次展示，关闭前请保存。</small></div><button class="secondary-button" data-action="copy-recovery-code">复制恢复码</button>` : ""}${r.error ? `<p class="form-error">${escapeHTML(r.error)}</p>` : ""}<button class="primary-button" data-action="issue-recovery-code" ${r.busy ? "disabled" : ""}>${r.busy ? "生成中…" : "生成 / 更新恢复码"}</button><small>生成新恢复码后旧码失效，已登录设备不受影响。</small><button class="secondary-button" data-action="close-recovery-settings">关闭</button></section></div>`;
}
function joinPage(error = "") {
  return `<main class="join-page"><h1 class="join-mark">嘎巴47</h1>${recoveryForm()}<form class="join-form" id="join-form"><h2>新成员加入</h2><label><span>群邀请码</span><input name="code" placeholder="请输入群邀请码" value="" autocomplete="off" autocapitalize="characters" /></label><label><span>你的昵称</span><input name="name" placeholder="群友认得出的名字" maxlength="20" autocomplete="nickname" /></label>${error ? `<p class="form-error">${escapeHTML(error)}</p>` : ""}<button class="primary-button" type="submit">进入嘎巴47 ${icon("arrow-right")}</button><p class="privacy-note">${icon("lock-simple")} 47群专属</p></form></main>`;
}

function identityIssuePage() {
  return `<main class="join-page identity-page"><h1 class="join-mark">嘎巴47</h1><section class="identity-card">${icon("shield-warning")}<h1>身份没有被覆盖</h1><p>检测到这台设备保存的旧身份与当前云端会话不同。为避免再创建一个用户，嘎巴已暂停自动建档。</p><small>如果原来的浏览器已经丢失身份，请使用专属恢复码，不要重新注册。</small><button class="secondary-button" data-action="retry">重新检查</button></section>${recoveryForm()}</main>`;
}
function loadingPage() { return `<div class="app-shell"><div class="loading-page"><div><span class="loading-mark"></span><strong>等待嘎巴</strong></div></div></div>`; }

function render() {
  if (state.booting) { app.innerHTML = loadingPage(); return; }
  if (state.identityIssue) { app.innerHTML = identityIssuePage(); return; }
  if (!state.user) { app.innerHTML = joinPage(); return; }
  const pages = { home: homePage, ranking: rankingPage, plaza: plazaPage, tools: integratedToolsPage, profile: integratedProfilePage, checkin: checkinPage };
  const page = (pages[state.route] || homePage)();
  const openReport = state.reportModal ? reportById(state.reportModal) : null;
  app.innerHTML = `<div class="app-shell">${page}${!["checkin", "tools"].includes(state.route) ? nav() : ""}${openReport ? reportModal(openReport) : ""}${state.memberModal ? memberDetailModal() : ""}${state.recoverySettings.open ? recoverySettingsModal() : ""}${state.toast ? `<div class="toast" role="status">${escapeHTML(state.toast)}</div>` : ""}</div>`;
  requestAnimationFrame(() => { paintReportCanvases(); paintProfilePoster(); });
}
function showToast(message) {
  state.toast = message;
  clearTimeout(state.toastTimer);
  render();
  state.toastTimer = setTimeout(() => { state.toast = ""; render(); }, 2400);
}
async function loadData() {
  if (!state.service) return;
  const data = await state.service.listData();
  state.checkins = data.checkins;
  state.profiles = data.profiles;
  state.catProfiles = data.catProfiles || [];
  const me = data.profiles.find((profile) => profile.id === state.service.userId);
  if (me && state.user) {
    state.user = { id: me.id, name: me.display_name, avatarPath: me.avatar_url || null, avatarUrl: me.avatar_url_signed || null };
    writeJSON(USER_KEY, state.user);
  }
  if (state.user) {
    const cloudProfile = state.catProfiles.find((profile) => profile.userId === state.user.id);
    const localProfile = normalizeCatProfile(readJSON(CAT_LOCAL_KEY) || {}, state.user.id);
    if (cloudProfile) writeJSON(CAT_LOCAL_KEY, cloudProfile);
    else if (readJSON(CAT_LOCAL_KEY)?.userId === state.user.id) replaceCatProfile(localProfile);
    else {
      const created = replaceCatProfile(defaultCatProfile(state.user.id));
      writeJSON(CAT_LOCAL_KEY, created);
    }
  }
}
async function connect() {
  if (PREVIEW_MODE) return;
  const cachedUser = readJSON(USER_KEY);
  state.loading = true;
  state.connection = "connecting";
  state.identityIssue = null;
  render();
  try {
    const service = await createService();
    state.service = service;
    const profile = await service.getOwnProfile();
    if (profile) {
      state.user = { id: profile.id, name: profile.display_name, avatarPath: profile.avatar_url || null, avatarUrl: profile.avatar_url_signed || null };
      writeJSON(USER_KEY, state.user);
      await loadData();
    } else if (cachedUser?.name) {
      if (isUUID(cachedUser.id) && cachedUser.id !== service.userId) {
        state.identityIssue = { localId: cachedUser.id, sessionId: service.userId };
        state.user = null;
      } else {
        try { localStorage.removeItem(USER_KEY); } catch {}
        state.user = null;
      }
    } else state.user = null;
    state.connection = "ready";
  } catch (error) {
    console.error("嘎巴47数据连接失败", error);
    state.connection = "error";
    if (!state.user) state.service = null;
  } finally {
    state.loading = false;
    state.booting = false;
    render();
  }
}

function openEditCheckin(id) {
  const item = state.checkins.find((checkin) => checkin.id === id && checkin.userId === state.user?.id);
  if (!item) return;
  const selections = parseParts(item);
  const parts = selections.length ? selections : [item.type].filter(Boolean);
  state.checkinForm = { ...emptyCheckinForm(), id: item.id, editing: true, date: localDateKey(item.createdAt), type: trainingTypeFor(parts), parts, duration: parseMinutes(item) || 5, photoUrl: item.photo || "", originalPhotoPath: item.photoPath || null, note: item.note || "" };
  state.route = "checkin";
  window.scrollTo({ top: 0 });
  render();
}
function closeCheckin() {
  if (state.checkinForm.photo && state.checkinForm.photoUrl) URL.revokeObjectURL(state.checkinForm.photoUrl);
  state.checkinForm = emptyCheckinForm();
  state.deleteConfirm = false;
  state.route = "home";
  render();
}

app.addEventListener("click", async (event) => {
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    if (routeButton.dataset.route === "checkin") state.checkinForm = emptyCheckinForm();
    if (routeButton.dataset.toolFocus) state.tools.focus = routeButton.dataset.toolFocus;
    state.reportModal = null;
    state.memberModal = null;
    state.showAllMembers = false;
    if (routeButton.dataset.route !== "profile") state.catEditor = { open: false, draft: null, saving: false, status: "" };
    state.route = routeButton.dataset.route;
    window.scrollTo({ top: 0, behavior: "smooth" });
    render();
    if (state.route === "tools" && state.tools.focus) requestAnimationFrame(() => document.querySelector(`#tool-${state.tools.focus}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    return;
  }
  const memberButton = event.target.closest("[data-member-id]");
  if (memberButton) { state.memberModal = memberButton.dataset.memberId; render(); return; }
  const catOptionButton = event.target.closest("[data-cat-field]");
  if (catOptionButton && state.catEditor.open) {
    state.catEditor.draft = { ...state.catEditor.draft, [catOptionButton.dataset.catField]: catOptionButton.dataset.catValue };
    render(); return;
  }
  const catTitleButton = event.target.closest("[data-cat-title]");
  if (catTitleButton && state.catEditor.open && !catTitleButton.disabled) {
    state.catEditor.draft = { ...state.catEditor.draft, selectedTitle: catTitleButton.dataset.catTitle };
    render(); return;
  }
  const achievementButton = event.target.closest("[data-achievement-rule]");
  if (achievementButton) { showToast(`解锁条件：${achievementButton.dataset.achievementRule}`); return; }
  const editButton = event.target.closest("[data-edit-checkin]");
  if (editButton) { openEditCheckin(editButton.dataset.editCheckin); return; }
  const dateButton = event.target.closest("[data-date]");
  if (dateButton) { state.checkinForm.date = dateButton.dataset.date; render(); return; }
  const partButton = event.target.closest("[data-part]");
  if (partButton) {
    const part = partButton.dataset.part;
    state.checkinForm.parts = state.checkinForm.parts.includes(part) ? state.checkinForm.parts.filter((item) => item !== part) : [...state.checkinForm.parts, part];
    state.checkinForm.type = trainingTypeFor(state.checkinForm.parts);
    render(); return;
  }
  const rankingPeriodButton = event.target.closest("[data-ranking-period]");
  if (rankingPeriodButton) {
    state.rankingPeriod = rankingPeriodButton.dataset.rankingPeriod;
    render(); return;
  }
  const calendarModeButton = event.target.closest("[data-calendar-mode]");
  if (calendarModeButton) {
    state.profileCalendarMode = calendarModeButton.dataset.calendarMode;
    render(); return;
  }
  const durationButton = event.target.closest("[data-duration]");
  if (durationButton) { state.checkinForm.duration = Math.min(600, Math.max(5, state.checkinForm.duration + Number(durationButton.dataset.duration))); render(); return; }
  const likeButton = event.target.closest("[data-like]");
  if (likeButton && state.service) {
    const item = state.checkins.find((checkin) => checkin.id === likeButton.dataset.like);
    if (!item) return;
    const previous = { liked: item.liked, likes: item.likes };
    item.liked = !item.liked;
    item.likes = Math.max(0, item.likes + (item.liked ? 1 : -1));
    render();
    try { await state.service.toggleLike(item.id); }
    catch { item.liked = previous.liked; item.likes = previous.likes; showToast("点赞没有保存，请再试一次"); }
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (action === "open-recovery-settings") {
    if (PREVIEW_MODE || state.connection !== "ready" || !state.service) { showToast("请先连接云端账号"); return; }
    state.recoverySettings = { open: true, code: "", busy: false, error: "" }; render(); return;
  }
  if (action === "close-recovery-settings") {
    if (state.recoverySettings.busy) return;
    state.recoverySettings = { open: false, code: "", busy: false, error: "" }; render(); return;
  }
  if (action === "issue-recovery-code" && state.service && !state.recoverySettings.busy) {
    if (!window.confirm("生成新恢复码后旧码将失效，确定继续？")) return;
    state.recoverySettings = { open: true, code: "", busy: true, error: "" }; render();
    try {
      const code = await state.service.issueRecoveryCode();
      if (!/^[0-9A-F]{32}$/.test(code || "")) throw new Error("未取得恢复码");
      state.recoverySettings = { open: true, code, busy: false, error: "" };
    } catch { state.recoverySettings = { open: true, code: "", busy: false, error: "生成失败，请检查网络后重试。" }; }
    render(); return;
  }
  if (action === "copy-recovery-code") {
    const code = state.recoverySettings.code;
    if (!code) return;
    try { await navigator.clipboard.writeText(code); showToast("恢复码已复制，请私下保存"); }
    catch { showToast("复制不可用，请长按恢复码手动复制"); }
    return;
  }
  if (action === "close-member") { state.memberModal = null; render(); return; }
  if (action === "toggle-member-list") { state.showAllMembers = !state.showAllMembers; render(); return; }
  if (action === "open-cat-editor") {
    const me = currentMember(memberStats());
    state.profileEditor.open = false;
    state.catEditor = { open: true, draft: { ...catProfileFor(me || state.user.id) }, saving: false, status: "" };
    render();
    requestAnimationFrame(() => document.querySelector(".cat-editor")?.scrollIntoView({ block: "start", behavior: "smooth" }));
    return;
  }
  if (action === "close-cat-editor") { state.catEditor = { open: false, draft: null, saving: false, status: "" }; render(); return; }
  if (action === "save-cat" && state.catEditor.open && !state.catEditor.saving) {
    const me = currentMember(memberStats());
    const unlocked = me ? unlockedFor(me) : { achievements: [] };
    const profile = normalizeCatProfile({
      ...state.catEditor.draft,
      userId: state.user.id,
      unlockedAchievements: unlocked.achievements.map((item) => item.id),
      updatedAt: new Date().toISOString(),
    }, state.user.id);
    state.catEditor.saving = true;
    state.catEditor.status = "";
    replaceCatProfile(profile);
    writeJSON(CAT_LOCAL_KEY, profile);
    render();
    try {
      const result = await state.service?.saveCatProfile(profile);
      state.catEditor = { open: false, draft: null, saving: false, status: "" };
      showToast(result?.synced === false ? "形象已保存在本机；运行猫咪数据库升级后可同步" : "运动猫已保存，广场和头像同步更新");
    } catch (error) {
      console.error("猫咪云端保存失败", error);
      state.catEditor = { ...state.catEditor, saving: false, status: "云端同步失败，本机形象已保留" };
      render();
    }
    return;
  }
  if (action === "open-report") {
    const report = reportById(actionButton.dataset.reportId);
    if (!report) { showToast("这期报表暂时不可用"); return; }
    state.reportModal = report.id;
    render();
    return;
  }
  if (action === "close-report") { state.reportModal = null; render(); return; }
  if (action === "save-report") {
    const report = reportById(actionButton.dataset.reportId);
    if (report) saveReportImage(report);
    return;
  }
  if (action === "open-profile-poster") { state.profilePosterOpen = true; render(); return; }
  if (action === "close-profile-poster") { state.profilePosterOpen = false; render(); return; }
  if (action === "save-profile-poster") {
    const me = currentMember(memberStats());
    if (me) await saveProfilePoster(me);
    return;
  }
  if (action === "roll-dice" && !state.tools.diceRolling) {
    state.tools.diceRolling = true;
    const previous = state.tools.diceIndex;
    let next = Math.floor(Math.random() * diceExercises.length);
    if (diceExercises.length > 1 && next === previous) next = (next + 1 + Math.floor(Math.random() * (diceExercises.length - 1))) % diceExercises.length;
    render();
    setTimeout(() => { state.tools.diceIndex = next; state.tools.diceRolling = false; render(); }, 900);
    return;
  }
  if (action === "calculate-heart") {
    const age = Number(document.querySelector("#age-input")?.value);
    const output = document.querySelector("#heart-output");
    if (!output) return;
    if (!Number.isFinite(age) || age < 12 || age > 100) {
      output.innerHTML = `<span>参考燃脂心率</span><strong>—</strong><small>请输入 12～100 岁</small>`;
      return;
    }
    const maximum = 220 - age;
    output.innerHTML = `<span>参考燃脂心率</span><strong>${Math.round(maximum * 0.6)}–${Math.round(maximum * 0.7)}</strong><small>次 / 分钟</small>`;
    return;
  }
  if (action === "calculate-bmi") {
    const height = Number(document.querySelector("#height-input")?.value);
    const weight = Number(document.querySelector("#weight-input")?.value);
    const output = document.querySelector("#bmi-output");
    if (!output) return;
    if (!Number.isFinite(height) || height < 100 || height > 230 || !Number.isFinite(weight) || weight < 25 || weight > 300) {
      output.innerHTML = `<span>你的 BMI</span><strong>—</strong><small>请检查身高和体重</small>`;
      return;
    }
    const bmi = weight / ((height / 100) ** 2);
    const category = bmi < 18.5 ? "体重偏低" : bmi < 24 ? "正常范围" : bmi < 28 ? "超重" : "肥胖";
    output.innerHTML = `<span>你的 BMI</span><strong>${bmi.toFixed(1)}</strong><small>${category}</small>`;
    return;
  }
  if (action === "retry") { state.booting = !state.user; await connect(); if (state.connection === "ready" && state.user) showToast("已经重新连上云端"); return; }
  if (action === "open-profile-editor") { state.catEditor = { open: false, draft: null, saving: false, status: "" }; state.profileEditor = { open: true, name: state.user?.name || "", avatar: null, avatarUrl: state.user?.avatarUrl || "", removeAvatar: false, status: "", saving: false }; render(); return; }
  if (action === "close-profile-editor") { if (state.profileEditor.avatar && state.profileEditor.avatarUrl) URL.revokeObjectURL(state.profileEditor.avatarUrl); state.profileEditor.open = false; render(); return; }
  if (action === "remove-avatar") { if (state.profileEditor.avatar && state.profileEditor.avatarUrl) URL.revokeObjectURL(state.profileEditor.avatarUrl); state.profileEditor.avatar = null; state.profileEditor.avatarUrl = ""; state.profileEditor.removeAvatar = true; render(); return; }
  if (action === "save-profile" && state.service && !state.profileEditor.saving) {
    const name = state.profileEditor.name.trim();
    if (!name) { state.profileEditor.status = "昵称不能为空"; render(); return; }
    state.profileEditor.saving = true; state.profileEditor.status = ""; render();
    try {
      const avatar = await state.service.updateProfile({ name, avatar: state.profileEditor.avatar, removeAvatar: state.profileEditor.removeAvatar, currentAvatarPath: state.user?.avatarPath });
      state.user = { ...state.user, name, ...avatar };
      writeJSON(USER_KEY, state.user);
      if (!PREVIEW_MODE) await loadData();
      else state.profiles.find((profile) => profile.id === state.user.id).display_name = name;
      state.profileEditor.open = false;
      showToast("资料已经更新");
    } catch (error) { state.profileEditor.saving = false; state.profileEditor.status = error.message.includes("policy") || error.message.includes("permission") ? "请先运行数据库升级脚本" : error.message; render(); }
    return;
  }
  if (action === "remove-checkin-photo") { if (state.checkinForm.photo && state.checkinForm.photoUrl) URL.revokeObjectURL(state.checkinForm.photoUrl); state.checkinForm.photo = null; state.checkinForm.photoUrl = ""; state.checkinForm.removePhoto = true; render(); return; }
  if (action === "close-checkin") { closeCheckin(); return; }
  if (action === "ask-delete") { state.deleteConfirm = true; render(); return; }
  if (action === "cancel-delete") { state.deleteConfirm = false; render(); return; }
  if (action === "confirm-delete" && state.service && state.checkinForm.id) {
    try {
      await state.service.deleteCheckin(state.checkinForm);
      if (!PREVIEW_MODE) await loadData(); else state.checkins = state.checkins.filter((item) => item.id !== state.checkinForm.id);
      state.checkinForm = emptyCheckinForm(); state.deleteConfirm = false; state.route = "home"; showToast("这条打卡已经删除");
    } catch (error) { console.error(error); state.deleteConfirm = false; showToast(error.message.includes("policy") || error.message.includes("permission") ? "请先运行数据库升级脚本" : "删除失败，请稍后再试"); }
    return;
  }
  if (action === "submit-checkin" && state.service && !state.checkinForm.submitting) {
    if (!state.checkinForm.parts.length) { showToast("请至少选择一项训练内容"); return; }
    state.checkinForm.submitting = true;
    const selectedDate = state.checkinForm.date;
    const [year, month, day] = selectedDate.split("-").map(Number);
    const originalTime = state.checkinForm.editing ? new Date(state.checkins.find((item) => item.id === state.checkinForm.id)?.createdAt || Date.now()) : new Date();
    const createdAt = new Date(year, month - 1, day, originalTime.getHours(), originalTime.getMinutes(), originalTime.getSeconds()).toISOString();
    const payload = { ...state.checkinForm, type: trainingTypeFor(state.checkinForm.parts), note: state.checkinForm.note.trim(), createdAt };
    render();
    try {
      if (payload.editing) await state.service.updateCheckin(payload); else await state.service.createCheckin(payload);
      if (!PREVIEW_MODE) await loadData();
      state.checkinForm = emptyCheckinForm(); state.route = "home";
      showToast(payload.editing ? "打卡已经更新" : selectedDate === localDateKey() ? "打卡成功，今天没白过" : "补打卡成功，记录已经归位");
    } catch (error) {
      console.error(error);
      state.checkinForm.submitting = false;
      const detail = `${error.code || ""} ${error.message || ""}`;
      const message = /23514|training_type|check constraint/i.test(detail)
        ? "训练内容不兼容，请刷新页面后重试"
        : /SESSION_REFRESH_FAILED|IDENTITY_CHANGED|jwt.*expired|invalid jwt|(^|\s)401(\s|$)/i.test(detail)
          ? "登录状态失效，请重新打开页面"
          : /policy|permission|42501|insufficient privilege/i.test(detail)
            ? "修改权限尚未完成升级，请联系管理员"
          : /fetch|network|timeout/i.test(detail)
            ? "网络连接失败，请检查网络后重试"
            : /storage|bucket|mime|file size/i.test(detail)
              ? "照片上传失败，请换一张照片后重试"
              : "保存失败，请稍后再试";
      showToast(message);
    }
  }
});

app.addEventListener("submit", async (event) => {
  if (event.target.id === "recovery-form") {
    event.preventDefault();
    const form = event.target;
    const code = String(new FormData(form).get("recovery") || "").replace(/[\s-]/g, "").toUpperCase();
    if (!/^[0-9A-F]{32}$/.test(code)) { state.recoveryError = "恢复码格式不正确，请检查后重试。"; render(); return; }
    const submit = form.querySelector("button[type=submit]");
    if (submit.disabled) return;
    submit.disabled = true; submit.textContent = "正在恢复…";
    state.recoveryError = "";
    try {
      const service = await createService();
      const profileId = await service.recoverIdentity(code);
      if (!isUUID(profileId)) { state.recoveryError = "恢复码无效、已更新或尝试过多，请确认后再试。"; render(); return; }
      state.identityIssue = null; state.user = null; state.booting = true;
      await connect();
      if (state.user?.id !== profileId) { state.recoveryError = "身份已关联，但数据暂未加载，请重新打开或重试。"; render(); }
      else showToast("身份已恢复，欢迎回来！");
    } catch { state.recoveryError = "网络连接失败，请稍后再试，不要重新注册。"; render(); }
    return;
  }
  if (event.target.id !== "join-form") return;
  event.preventDefault();
  const data = new FormData(event.target);
  const code = String(data.get("code") || "").trim().toUpperCase();
  const name = String(data.get("name") || "").trim();
  if (code !== GROUP_CODE) { app.innerHTML = joinPage("邀请码不对，再问问群友。"); return; }
  if (!name) { app.innerHTML = joinPage("先写一个群友认得出的昵称。"); return; }
  try {
    if (!state.service) state.service = await createService();
    const existing = await state.service.getOwnProfile();
    if (existing) state.user = { id: existing.id, name: existing.display_name, avatarPath: existing.avatar_url || null, avatarUrl: existing.avatar_url_signed || null };
    else {
      if (await state.service.hasDisplayName(name)) { app.innerHTML = joinPage("这个昵称已经存在，请使用上方恢复码找回旧账号，或联系管理员。"); return; }
      await state.service.ensureProfile(name); state.user = { id: state.service.userId, name, avatarPath: null, avatarUrl: null };
    }
    writeJSON(USER_KEY, state.user);
    state.connection = "ready";
    await loadData();
    render();
  } catch (error) { console.error(error); app.innerHTML = joinPage("加入失败，请检查网络后重试。"); }
});

app.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (event.target.id === "photo-input") {
    state.checkinForm.uploadStatus = "正在压缩…"; render();
    try {
      const compressed = await compressImage(file);
      if (state.checkinForm.photo && state.checkinForm.photoUrl) URL.revokeObjectURL(state.checkinForm.photoUrl);
      state.checkinForm.photo = compressed; state.checkinForm.photoUrl = URL.createObjectURL(compressed); state.checkinForm.removePhoto = false; state.checkinForm.uploadStatus = `已压缩到 ${Math.round(compressed.size / 1024)}KB`;
    } catch (error) { state.checkinForm.uploadStatus = error.message; }
    render();
  }
  if (event.target.id === "avatar-input") {
    state.profileEditor.status = "正在压缩…"; render();
    try {
      const compressed = await compressImage(file, 300 * 1024);
      if (state.profileEditor.avatar && state.profileEditor.avatarUrl) URL.revokeObjectURL(state.profileEditor.avatarUrl);
      state.profileEditor.avatar = compressed; state.profileEditor.avatarUrl = URL.createObjectURL(compressed); state.profileEditor.removeAvatar = false; state.profileEditor.status = `头像已压缩到 ${Math.round(compressed.size / 1024)}KB`;
    } catch (error) { state.profileEditor.status = error.message; }
    render();
  }
});

app.addEventListener("input", (event) => {
  if (event.target.id === "note-input") state.checkinForm.note = event.target.value;
  if (event.target.id === "profile-name-input") state.profileEditor.name = event.target.value;
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.reportModal) { state.reportModal = null; render(); }
  else if (event.key === "Escape" && state.memberModal) { state.memberModal = null; render(); }
  else if (event.key === "Escape" && state.profilePosterOpen) { state.profilePosterOpen = false; render(); }
});

if (PREVIEW_MODE) {
  previewData();
  if (PREVIEW_REPORT === "week" || PREVIEW_REPORT === "month") {
    state.reportModal = scheduledReports().find((report) => report.reportType === PREVIEW_REPORT)?.id || null;
  }
  render();
}
else { render(); connect(); }

if ("serviceWorker" in navigator && !PREVIEW_MODE) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
