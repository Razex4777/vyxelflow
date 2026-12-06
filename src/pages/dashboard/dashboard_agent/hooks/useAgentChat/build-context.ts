/**
 * Build the agent context from current state — pure function
 */
import type {
  AgentContext,
  OwnerContext,
  PageContext as AgentPageContext,
  EnrichedContext,
} from '../../types';
import type { SubagentRun } from '../../types/subagent';

export function buildAgentContext(
  ownerContext: OwnerContext | null,
  selectedPage: any,
  routeCtx: any,
  enrichedContext: EnrichedContext | null,
  subagents: SubagentRun[] = [],
): AgentContext {
  const owner: OwnerContext = ownerContext || {
    name: 'Owner',
    email: '',
    planName: 'Free',
  };

  let page: AgentPageContext | null = null;
  if (selectedPage) {
    const sp = selectedPage as any;

    page = {
      // Identity
      pageId: selectedPage.page_id,
      pageName: selectedPage.page_name || 'Unnamed Page',
      about: sp.about ?? null,
      bio: sp.bio ?? null,
      description: sp.description ?? null,
      mission: sp.mission ?? null,
      category: sp.category ?? null,
      companyOverview: sp.company_overview ?? null,
      founded: sp.founded ?? null,
      generalInfo: sp.general_info ?? null,

      // Metrics
      fanCount: sp.fan_count ?? null,
      followersCount: sp.followers_count ?? null,
      talkingAboutCount: sp.talking_about_count ?? null,
      wereHereCount: sp.were_here_count ?? null,
      ratingCount: sp.rating_count ?? null,
      overallStarRating: sp.overall_star_rating ?? null,

      // Contact
      website: sp.website ?? null,
      phone: sp.phone ?? null,
      emails: sp.emails ?? null,
      singleLineAddress: sp.single_line_address ?? null,
      whatsappNumber: sp.whatsapp_number ?? null,
      hours: sp.hours ?? null,

      // Location
      location: sp.location ?? null,

      // Status
      isVerified: sp.is_verified ?? false,
      botActive: sp.bot_active ?? false,
      isPublished: sp.is_published ?? true,

      // Visual
      pictureUrl: sp.picture_url ?? null,
      coverUrl: sp.cover_url ?? null,

      // Social
      link: sp.link ?? null,
      username: sp.username ?? null,

      // Custom prompt (minimal fetch from chatbot_settings, for Layer 9)
      customPrompt: enrichedContext?.customPrompt?.text ?? undefined,
      customPromptEnabled: enrichedContext?.customPrompt?.enabled ?? false,
      preferredLanguage: enrichedContext?.customPrompt?.preferredLanguage ?? undefined,
      conversationStyle: enrichedContext?.customPrompt?.conversationStyle ?? undefined,
    };
  }

  return {
    owner,
    page,
    route: routeCtx,
    enriched: enrichedContext,
    subagents,
  };
}
