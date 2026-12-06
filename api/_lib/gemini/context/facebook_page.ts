/**
 * Facebook Page Context Builder
 * Formats page data from Supabase into AI-friendly context (Arabic/Darija)
 */

import type { FacebookPage } from '../../services/supabase/types/index.js';

export interface PageContext {
  pageName: string;
  about: string;
  category: string;
  categoryList: string;
  description: string;
  mission: string;
  founded: string;
  fanCount: string;
  followersCount: string;
  website: string;
  phone: string;
  emails: string;
  address: string;
  whatsapp: string;
  location: string;
  hours: string;
  isVerified: boolean;
  rating: string;
  link: string;
  username: string;
}

/**
 * Build context from Facebook page data
 */
export function buildPageContext(page: FacebookPage): PageContext {
  // Format location
  const location = page.location 
    ? `${page.location.city || ''}, ${page.location.country || ''}`.trim().replace(/^,\s*|,\s*$/g, '')
    : '';

  // Format category list
  const categoryList = page.category_list && Array.isArray(page.category_list)
    ? page.category_list.map((c: any) => c.name).join(', ')
    : '';

  // Format emails
  const emails = page.emails && Array.isArray(page.emails)
    ? page.emails.join(', ')
    : '';

  // Format hours in Arabic
  const dayNames: Record<string, string> = {
    'mon': 'الاثنين', 'tue': 'الثلاثاء', 'wed': 'الأربعاء',
    'thu': 'الخميس', 'fri': 'الجمعة', 'sat': 'السبت', 'sun': 'الأحد'
  };
  
  const hours = page.hours && typeof page.hours === 'object'
    ? Object.entries(page.hours).map(([day, time]) => {
        const dayAr = dayNames[day.toLowerCase().substring(0, 3)] || day;
        return `${dayAr}: ${time}`;
      }).join(' | ')
    : '';

  // Format rating
  const rating = page.overall_star_rating 
    ? `${page.overall_star_rating}/5 ⭐ (${page.rating_count || 0} تقييم)`
    : '';

  return {
    pageName: page.page_name || 'البيزنس',
    about: page.about || '',
    category: page.category || '',
    categoryList,
    description: page.description || '',
    mission: page.mission || '',
    founded: page.founded || '',
    fanCount: page.fan_count ? page.fan_count.toLocaleString('ar-DZ') : '',
    followersCount: page.followers_count ? page.followers_count.toLocaleString('ar-DZ') : '',
    website: page.website || '',
    phone: page.phone || '',
    emails,
    address: page.single_line_address || '',
    whatsapp: page.whatsapp_number || '',
    location,
    hours,
    isVerified: page.is_verified || false,
    rating,
    link: page.link || '',
    username: page.username || ''
  };
}

/**
 * Format page context for AI prompt (in Arabic/Darija)
 */
export function formatPageContextForPrompt(context: PageContext): string {
  const sections: string[] = [
    '═══════════════════════════════════',
    '🏪 معلومات البيزنس',
    '═══════════════════════════════════'
  ];

  // Basic info
  sections.push(`📛 الاسم: ${context.pageName}`);
  if (context.username) sections.push(`🔗 @${context.username}`);
  if (context.category) sections.push(`📂 الفئة: ${context.category}`);
  if (context.isVerified) sections.push(`✅ صفحة موثقة`);

  // About
  if (context.about) {
    sections.push('');
    sections.push(`📝 نبذة: ${context.about}`);
  }
  if (context.description) {
    sections.push(`📋 الوصف: ${context.description}`);
  }
  if (context.mission) {
    sections.push(`🎯 المهمة: ${context.mission}`);
  }

  // Contact info
  const hasContact = context.phone || context.whatsapp || context.emails || context.website;
  if (hasContact) {
    sections.push('');
    sections.push('📞 معلومات الاتصال:');
    if (context.phone) sections.push(`   تيليفون: ${context.phone}`);
    if (context.whatsapp) sections.push(`   واتساب: ${context.whatsapp}`);
    if (context.emails) sections.push(`   إيميل: ${context.emails}`);
    if (context.website) sections.push(`   الموقع: ${context.website}`);
  }

  // Location
  if (context.address || context.location) {
    sections.push('');
    sections.push('📍 العنوان:');
    if (context.address) sections.push(`   ${context.address}`);
    if (context.location && context.location !== context.address) {
      sections.push(`   ${context.location}`);
    }
  }

  // Hours
  if (context.hours) {
    sections.push('');
    sections.push(`🕐 أوقات العمل: ${context.hours}`);
  }

  // Stats
  const hasStats = context.followersCount || context.fanCount || context.rating;
  if (hasStats) {
    sections.push('');
    sections.push('📊 الإحصائيات:');
    if (context.followersCount) sections.push(`   متابعين: ${context.followersCount}`);
    if (context.fanCount) sections.push(`   معجبين: ${context.fanCount}`);
    if (context.rating) sections.push(`   التقييم: ${context.rating}`);
  }

  return sections.join('\n');
}
