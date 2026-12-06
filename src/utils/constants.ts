export const LOTTIE = {
  // Business & Growth
  analytics: "https://assets-v2.lottiefiles.com/a/852aaf72-1178-11ee-8aba-eb330ffe296b/qxPPu4AXs7.json",
  dashboard: "https://assets-v2.lottiefiles.com/a/480ed9e8-1181-11ee-8d0d-13c7bf3f5a4d/ekYzZrQXUy.json",
  growth: "https://assets-v2.lottiefiles.com/a/e31bfa8c-117d-11ee-ba1c-f74aca47d650/pEP2ZD4Gim.json",
  orderReceived: "https://assets-v2.lottiefiles.com/a/d0224176-1177-11ee-b8a0-0b204564e906/rsF6sWWrw1.json",

  // AI & Tech
  network: "https://assets-v2.lottiefiles.com/a/fd4cc55c-1183-11ee-a6fe-978d39bc2cbf/EydXZEYlLc.json",
  aiRobot: "https://assets-v2.lottiefiles.com/a/7d4f4568-1152-11ee-8717-efe6c49323b2/fKlMKylKZA.json",
  aiTechnology: "https://assets-v2.lottiefiles.com/a/1fd76874-118a-11ee-82bf-77e12175636b/Mz1YcMGLu5.json",

  // Auth & Security
  security: "https://assets-v2.lottiefiles.com/a/10b4acc0-1181-11ee-b082-a3dd16515bca/tmidtsm9sd.json", // Order List
  fingerprint: "https://assets-v2.lottiefiles.com/a/bd5f1586-1164-11ee-97d6-2b28cdc47a76/sFds2m8Eyl.json", // Rocket Launch
  otpVerification: "https://assets-v2.lottiefiles.com/a/e870e9f6-117e-11ee-b313-ab43bc840e94/bbRLTrX7eQ.json",
  password: "https://assets-v2.lottiefiles.com/a/fc47af12-b6a8-11ee-a0ad-0fac85938d13/xuXuWokSpE.json",
};

/**
 * Agent-specific Lottie animations for the AI chat streaming states.
 * Each URL points to a free Lottie JSON animation from lottiefiles.com.
 */
export const AGENT_LOTTIE = {
  idle: "https://assets-v2.lottiefiles.com/a/98a5f1ec-1164-11ee-b120-e331a2c2ea3f/3QGtokrfU5.json",
  thinking: "https://assets-v2.lottiefiles.com/a/239fe9fe-1185-11ee-b447-9b4ee004d378/1hEyunTIq2.json",
  streaming: "https://assets-v2.lottiefiles.com/a/6519f730-cd0a-11ee-a285-bf6f72cc5e57/SwauXkRpeR.json",
  runningTools: "https://assets-v2.lottiefiles.com/a/2d772004-1168-11ee-b1e2-23fb43bd2991/2koWNZKzd2.json",
  awaiting_user: "https://assets-v2.lottiefiles.com/a/7732100c-1170-11ee-a2a9-077c2d1adb25/MMfc5vT8hG.json",
  error: "https://assets-v2.lottiefiles.com/a/dc0db5d2-1182-11ee-9b66-ff4e01455d1b/wWNoexvXdW.json",
  waiting: "https://assets-v2.lottiefiles.com/a/219dc638-1173-11ee-83a3-b312026c2fd7/AkGvOWLprZ.json",
};


// Logo URLs with local fallback
const SUPABASE_LOGO_URL = "/vyxel-logo-transparent.webp";
const LOCAL_LOGO_URL = "/vyxel-logo-transparent.webp";

// Default user avatar and banner for new users
export const DEFAULT_AVATAR_URL = "https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_avatar.png";
export const DEFAULT_BANNER_URL = "https://storage.vyxelflow.com/object/public/Defaults/new_users_avatar_banners/default_banner.png";

export const IMAGES = {
  // Auth
  secureVault: "/assets/auth/secure-vault.png",
  rocketSuccess: "/assets/auth/rocket-success.png",

  // Logo - prefer local, fallback to Supabase
  logo: LOCAL_LOGO_URL,
  logoFallback: SUPABASE_LOGO_URL,

  // Default user images
  defaultAvatar: DEFAULT_AVATAR_URL,
  defaultBanner: DEFAULT_BANNER_URL,

  // General
  heroBrain: "/assets/hero-brain.png",
  dashboardMockup: "/assets/dashboard-mockup.png",
};


// Helper to get logo with fallback
export function getLogoUrl(): string {
  return IMAGES.logo;
}
