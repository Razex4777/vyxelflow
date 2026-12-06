/**
 * Facebook Messenger User Context Builder
 * Fetches user profile from Messenger Platform API using PSID
 * 
 * API Reference: https://developers.facebook.com/docs/messenger-platform/identity/user-profile
 * 
 * Available fields (no permission needed):
 * - id: PSID (Page-Scoped ID)
 * - name: Full name
 * - first_name: First name
 * - last_name: Last name
 * - profile_pic: Profile picture URL
 * 
 * Fields requiring permissions (must be approved via App Review):
 * - locale: User's Facebook locale (requires pages_user_locale)
 * - timezone: GMT offset (requires pages_user_timezone)
 * - gender: Gender selected by user (requires pages_user_gender)
 * 
 * To enable permissions:
 * 1. Go to Meta Developer Console > Your App > Use Cases
 * 2. Select "Messenger from Meta" > Permissions and features
 * 3. Request access for pages_user_gender, pages_user_locale, pages_user_timezone
 */

export interface MessengerUserProfile {
  id: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  profile_pic?: string;
  locale?: string;        // Requires pages_user_locale permission
  timezone?: number;      // GMT offset, requires pages_user_timezone permission
  gender?: string;        // Requires pages_user_gender permission
}

export interface UserContext {
  psid: string;
  name: string;
  firstName?: string;
  lastName?: string;
  profilePicUrl?: string;
  locale: string;         // Default: ar_DZ (Algerian Arabic)
  timezone: number;       // Default: +1 (Algeria GMT+1)
  gender?: string;        // From Facebook API (if user made it public)
  platform?: 'page' | 'instagram'; // The platform the user is chatting from
  acquisitionSource?: AcquisitionSource; // How the user reached the page (ad, link, etc.)
  priorConversationSummary?: string | null; // AI summary of pre-integration conversations
}

export interface AcquisitionSource {
  source: string;          // 'ADS', 'MESSENGER_CODE', 'SHORTLINK', etc.
  refParam: string | null; // Custom ref string (e.g. 'summer_sale_2026')
  adId: number | null;     // Facebook ad ID if from an ad
  campaignId: number | null;
  createdAt: string;       // When the referral was captured
}

// Algeria defaults
const ALGERIA_TIMEZONE = 'Africa/Algiers';
const ALGERIA_TIMEZONE_OFFSET = 1; // GMT+1
const DEFAULT_LOCALE = 'ar_DZ';    // Algerian Arabic

/**
 * Fetch Messenger user profile using PSID and Page Access Token
 * This is the person messaging the Facebook Page (customer)
 */
export async function fetchUserProfile(
  psid: string,
  pageAccessToken: string
): Promise<MessengerUserProfile | null> {

  // Full field set — works for Messenger PSIDs. Commenter IDs from feed
  // webhooks may not support all fields (e.g. first_name), causing error 100.
  // We retry with a minimal field set if that happens.
  const FULL_FIELDS = 'id,name,first_name,last_name,profile_pic,locale,timezone,gender';
  const MINIMAL_FIELDS = 'id,name,profile_pic';

  // Try the full field set first.
  const result = await tryFetchProfile(psid, pageAccessToken, FULL_FIELDS);
  if (result) return result;

  // Retry with minimal fields — the first call may have failed because
  // the ID is a commenter (not a PSID) and doesn't support first_name etc.
  console.log('[User Context] Full fields failed, retrying with minimal fields (id,name,profile_pic)...');
  const minimal = await tryFetchProfile(psid, pageAccessToken, MINIMAL_FIELDS);
  if (minimal) return minimal;

  // Last resort: the Conversations API. With Standard Access, the User
  // Profile API returns error 100/subcode 33 for anyone who doesn't have a
  // role on the app (i.e. every real customer). The page's own conversation
  // list still exposes participant names, so we recover the real name there.
  console.log('[User Context] Profile API failed (likely Standard Access limit), trying Conversations API...');
  return fetchNameFromConversations(psid, pageAccessToken);
}

/**
 * Fallback: recover the user's real name from the page's conversation list.
 * GET /me/conversations?user_id={psid}&fields=participants works with plain
 * pages_messaging Standard Access, unlike the User Profile API which needs
 * the "Business Asset User Profile Access" advanced feature for non-admins.
 * Only the name is available here — no profile_pic / locale / gender.
 */
async function fetchNameFromConversations(
  psid: string,
  pageAccessToken: string
): Promise<MessengerUserProfile | null> {
  try {
    const url = new URL('https://graph.facebook.com/v25.0/me/conversations');
    url.searchParams.set('fields', 'participants');
    url.searchParams.set('user_id', psid);
    url.searchParams.set('access_token', pageAccessToken);

    const response = await fetch(url.toString());
    if (!response.ok) {
      const errorText = await response.text();
      console.log('[User Context] Conversations API failed:', response.status, errorText.substring(0, 200));
      return null;
    }

    const data = await response.json();
    const participants = data?.data?.[0]?.participants?.data as Array<{ id: string; name?: string }> | undefined;
    const user = participants?.find(p => p.id === psid);

    if (!user?.name) {
      console.log('[User Context] Conversations API returned no participant match for PSID');
      return null;
    }

    console.log('[User Context] ✅ Recovered name from Conversations API');
    const nameParts = user.name.trim().split(/\s+/);
    return {
      id: psid,
      name: user.name,
      first_name: nameParts[0],
      last_name: nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined,
    };
  } catch (error) {
    console.log('[User Context] Conversations API exception:', error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Internal: single Graph API attempt with a given field set.
 */
async function tryFetchProfile(
  psid: string,
  pageAccessToken: string,
  fields: string
): Promise<MessengerUserProfile | null> {
  try {
    // Build URL safely without exposing token in logs
    const url = new URL(`https://graph.facebook.com/v25.0/${encodeURIComponent(psid)}`);
    url.searchParams.set('fields', fields);
    url.searchParams.set('access_token', pageAccessToken);

    const response = await fetch(url.toString());

    if (!response.ok) {
      const errorText = await response.text();
      console.log('[User Context] Failed to fetch profile:', response.status, errorText.substring(0, 200));
      return null;
    }

    const data = await response.json();

    if (data.error) {
      console.log('[User Context] API error:', data.error.message);
      return null;
    }

    return data as MessengerUserProfile;
  } catch (error) {
    console.log('[User Context] Exception:', error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Build user context from Messenger profile
 * Uses Facebook API data with Algeria defaults for missing fields
 */
export function buildUserContext(profile: MessengerUserProfile | null): UserContext | null {
  if (!profile) return null;

  return {
    psid: profile.id,
    name: profile.name || profile.first_name || '',
    firstName: profile.first_name,
    lastName: profile.last_name,
    profilePicUrl: profile.profile_pic,
    locale: profile.locale || DEFAULT_LOCALE,
    timezone: profile.timezone ?? ALGERIA_TIMEZONE_OFFSET,
    gender: profile.gender,  // Only set if Facebook provides it
    platform: undefined      // Will be set by message processor
  };
}

/**
 * Get current time in Algeria timezone
 */
function getAlgeriaTime(): string {
  const now = new Date();
  const options: Intl.DateTimeFormatOptions = {
    timeZone: ALGERIA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  return now.toLocaleTimeString('ar-DZ', options);
}

/**
 * Get greeting based on Algeria time
 */
function getTimeGreeting(): string {
  const now = new Date();
  const algeriaHour = parseInt(now.toLocaleString('en-US', {
    timeZone: ALGERIA_TIMEZONE,
    hour: '2-digit',
    hour12: false
  }));

  if (algeriaHour >= 5 && algeriaHour < 12) return 'صباح الخير';
  if (algeriaHour >= 12 && algeriaHour < 17) return 'مساء الخير';
  if (algeriaHour >= 17 && algeriaHour < 21) return 'مساء النور';
  return 'ليلة سعيدة';
}

/**
 * Sanitize a referral ref parameter before injecting into the AI prompt.
 * Strips newlines/tabs (could break prompt structure), caps length to prevent
 * prompt injection via crafted m.me links.
 */
function sanitizeRefParam(ref: string): string {
  return ref.replace(/[\r\n\t]/g, ' ').substring(0, 50);
}

/**
 * Format user context for AI prompt (in Algerian Darija)
 */
export function formatUserContextForPrompt(userContext: UserContext | null): string {
  const algeriaTime = getAlgeriaTime();
  const greeting = getTimeGreeting();

  const parts: string[] = [
    '═══════════════════════════════════',
    '📱 معلومات الزبون اللي راه يهدر معاك',
    '═══════════════════════════════════'
  ];

  if (userContext) {
    // Customer name
    if (userContext.firstName && userContext.lastName) {
      parts.push(`👤 الاسم: ${userContext.firstName} ${userContext.lastName}`);
    } else if (userContext.name) {
      parts.push(`👤 الاسم: ${userContext.name}`);
    }

    parts.push(`🆔 ID: ${userContext.psid}`);

    // Gender (only if Facebook provides it)
    if (userContext.gender) {
      const genderArabic = userContext.gender === 'male' ? 'ذكر' : userContext.gender === 'female' ? 'أنثى' : userContext.gender;
      parts.push(`⚧️ الجنس: ${genderArabic}`);
    }

    // Locale
    const localeDisplay = userContext.locale === DEFAULT_LOCALE ? 'عربية جزائرية' : userContext.locale;
    parts.push(`🌍 اللغة: ${localeDisplay}`);

    // Timezone
    const tzOffset = userContext.timezone >= 0 ? `+${userContext.timezone}` : `${userContext.timezone}`;
    const tzNote = userContext.timezone === ALGERIA_TIMEZONE_OFFSET ? ' (الجزائر)' : '';
    parts.push(`⏰ المنطقة الزمنية: GMT${tzOffset}${tzNote}`);

    // Platform (Instagram vs Messenger)
    const platformDisplay = userContext.platform === 'instagram' ? 'إنستغرام (Instagram)' : 'فيسبوك ماسنجر (Facebook Messenger)';
    parts.push(`💬 المنصة المحادثة: ${platformDisplay}`);

    // Acquisition source (ad, link, etc.)
    if (userContext.acquisitionSource) {
      const acq = userContext.acquisitionSource;
      const sourceMap: Record<string, string> = {
        'ADS': 'إعلان فيسبوك (Facebook Ad)',
        'MESSENGER_CODE': 'رمز ماسنجر (Messenger Code)',
        'SHORTLINK': 'رابط مختصر (m.me link)',
        'POSTBACK': 'زر (Postback)',
      };
      const sourceDisplay = sourceMap[acq.source] || acq.source;
      parts.push(`📣 مصدر الوصول: ${sourceDisplay}`);
      if (acq.refParam) {
        const safeRef = sanitizeRefParam(acq.refParam);
        parts.push(`🏷️ معرف الحملة: ${safeRef}`);
      }
      if (acq.adId) {
        parts.push(`📊 رقم الإعلان: ${acq.adId}`);
      }
    }

    // Prior conversation summary (from Graph API backfill)
    if (userContext.priorConversationSummary) {
      parts.push('');
      parts.push('📝 ملخص المحادثة السابقة مع الزبون:');
      parts.push(userContext.priorConversationSummary);
    }

  } else {
    parts.push('👤 الاسم: غير متوفر');
  }

  // Algeria time context
  parts.push('');
  parts.push(`🇩🇿 التوقيت الجزائري: ${algeriaTime} (${greeting})`);

  // Instructions for AI
  parts.push('');
  parts.push('💡 تعليمات:');
  if (userContext?.firstName) {
    parts.push(`- نادي الزبون باسمو "${userContext.firstName}" باش تكون المحادثة ودية`);
  }
  if (userContext?.gender) {
    parts.push('- استعمل الضمائر المناسبة للجنس في الكلام');
  } else {
    parts.push('- استعمل ضمائر محايدة (أنت، حضرتك) لأن الجنس غير معروف');
  }
  parts.push('- استعمل التحية المناسبة للوقت');
  parts.push('- كون ودود ومحترف في نفس الوقت');
  if (userContext?.acquisitionSource) {
    const acq = userContext.acquisitionSource;
    if (acq.source === 'ADS') {
      parts.push('- الزبون جاك من إعلان! رحب بيه واذكر الحملة الإعلانية باش يلقاى اهتمام. خلي الإجابة متعلقة باللي شافو في الإعلان.');
      if (acq.refParam) {
        const safeRef = sanitizeRefParam(acq.refParam);
        parts.push(`- معرف الحملة: "${safeRef}". استعمله باش تخصص الرد حسب الحملة.`);
      }
    } else if (acq.source === 'SHORTLINK') {
      parts.push('- الزبون جاك من رابط m.me. اسألو شكون قادو للصفحة باش تفهم حاجتو.');
    }
  }
  if (userContext?.priorConversationSummary) {
    parts.push('- عندك ملخص تاع محادثة سابقة مع هاد الزبون. استعملو باش تكمل من فين وقفوا، ما تبدش من الصفر. اذكر حاجات من المحادثة السابقة باش يفهم الزبون انك راك متابع معاه.');
  }

  return parts.join('\n');
}
