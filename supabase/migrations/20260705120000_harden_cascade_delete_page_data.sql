-- Harden cascade_delete_page_data: ownership check + locked search_path + revoked anon/PUBLIC execute.
-- The original version (deployed 2026-07-05) was SECURITY DEFINER with NO auth check and EXECUTE
-- granted to anon/PUBLIC — anyone holding the public anon key could wipe any page's data across
-- 35 tables just by knowing its (public) Facebook page ID.

CREATE OR REPLACE FUNCTION public.cascade_delete_page_data(p_page_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_deleted jsonb := '{}'::jsonb;
  v_count integer;
  v_owner uuid;
  v_is_service boolean;
BEGIN
  -- ── Authorization guard ──
  -- Only the page owner (auth.uid() matching facebook_pages.user_id) or the
  -- service_role (server-side callers) may cascade-delete a page.
  SELECT user_id INTO v_owner FROM public.facebook_pages WHERE page_id = p_page_id;

  IF v_owner IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'page_not_found');
  END IF;

  v_is_service := coalesce(auth.jwt()->>'role', '') = 'service_role';

  IF NOT v_is_service AND (auth.uid() IS NULL OR auth.uid() <> v_owner) THEN
    RAISE EXCEPTION 'Not authorized to delete this page';
  END IF;

  -- ── Knowledge Base ──
  DELETE FROM public.knowledge_scan_suggestions WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('knowledge_scan_suggestions', v_count);

  DELETE FROM public.knowledge_gaps WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('knowledge_gaps', v_count);

  DELETE FROM public.knowledge_base WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('knowledge_base', v_count);

  DELETE FROM public.knowledge_categories WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('knowledge_categories', v_count);

  -- ── Auto Learn ──
  DELETE FROM public.auto_learn_runs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('auto_learn_runs', v_count);

  DELETE FROM public.auto_learn_settings WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('auto_learn_settings', v_count);

  -- ── Protocols ──
  DELETE FROM public.protocol_logs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('protocol_logs', v_count);

  DELETE FROM public.protocols WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('protocols', v_count);

  -- ── Director ──
  DELETE FROM public.director_reports WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('director_reports', v_count);

  DELETE FROM public.director_settings WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('director_settings', v_count);

  -- ── Chat & Conversations ──
  DELETE FROM public.conversation_summaries WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('conversation_summaries', v_count);

  DELETE FROM public.messenger_engagement_state WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('messenger_engagement_state', v_count);

  DELETE FROM public.chat_logs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('chat_logs', v_count);

  -- ── Dashboard Agent ──
  DELETE FROM public.subagent_runs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('subagent_runs', v_count);

  DELETE FROM public.dashboard_agent_logs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('dashboard_agent_logs', v_count);

  DELETE FROM public.tool_approval_queue WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('tool_approval_queue', v_count);

  DELETE FROM public.user_agent_config WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('user_agent_config', v_count);

  -- ── Bot Config ──
  DELETE FROM public.chatbot_settings WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('chatbot_settings', v_count);

  -- ── Voice Personas ──
  DELETE FROM public.voice_personas WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('voice_personas', v_count);

  -- ── Urgence ──
  DELETE FROM public.urgence_tickets WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('urgence_tickets', v_count);

  -- ── Moderation ──
  DELETE FROM public.comment_offender_strikes WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('comment_offender_strikes', v_count);

  DELETE FROM public.comment_processing_claims WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('comment_processing_claims', v_count);

  DELETE FROM public.blacklisted_users WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('blacklisted_users', v_count);

  -- ── Notifications ──
  DELETE FROM public.notifications WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('notifications', v_count);

  -- ── Token Usage ──
  DELETE FROM public.token_usage WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('token_usage', v_count);

  -- ── User Referrals (page-scoped) ──
  DELETE FROM public.user_referrals WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('user_referrals', v_count);

  -- ── Facebook Page Insights ──
  DELETE FROM public.facebook_page_insights WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('facebook_page_insights', v_count);

  -- ── Studio (Content Scheduling) ──
  DELETE FROM public.studio_publish_logs WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_publish_logs', v_count);

  DELETE FROM public.studio_calendar_slots WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_calendar_slots', v_count);

  DELETE FROM public.studio_events WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_events', v_count);

  DELETE FROM public.studio_assets WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_assets', v_count);

  DELETE FROM public.studio_ai_plans WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_ai_plans', v_count);

  DELETE FROM public.studio_brand_kit WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_brand_kit', v_count);

  DELETE FROM public.studio_niche_profile WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_niche_profile', v_count);

  DELETE FROM public.studio_insights_cache WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_insights_cache', v_count);

  DELETE FROM public.studio_settings WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('studio_settings', v_count);

  -- ── Finally, delete the page itself ──
  DELETE FROM public.facebook_pages WHERE page_id = p_page_id;
  GET DIAGNOSTICS v_count = ROW_COUNT; v_deleted := v_deleted || jsonb_build_object('facebook_pages', v_count);

  RETURN jsonb_build_object('success', true, 'deleted', v_deleted);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.cascade_delete_page_data(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.cascade_delete_page_data(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.cascade_delete_page_data(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cascade_delete_page_data(text) TO service_role;
