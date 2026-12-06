export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      agent_skills: {
        Row: {
          category: string
          created_at: string
          description: string | null
          display_name: string
          file_manifest: Json
          id: string
          is_active: boolean
          is_built_in: boolean
          requires_plan: string
          skill_slug: string
          ui_metadata: Json
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          display_name: string
          file_manifest?: Json
          id?: string
          is_active?: boolean
          is_built_in?: boolean
          requires_plan?: string
          skill_slug: string
          ui_metadata?: Json
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          display_name?: string
          file_manifest?: Json
          id?: string
          is_active?: boolean
          is_built_in?: boolean
          requires_plan?: string
          skill_slug?: string
          ui_metadata?: Json
        }
        Relationships: []
      }
      api_bans: {
        Row: {
          ban_type: string
          banned_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean | null
          metadata: Json | null
          reason: string
          severity: string
          unbanned_at: string | null
          user_id: string
        }
        Insert: {
          ban_type: string
          banned_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          reason: string
          severity?: string
          unbanned_at?: string | null
          user_id: string
        }
        Update: {
          ban_type?: string
          banned_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          reason?: string
          severity?: string
          unbanned_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          permissions: string[] | null
          total_requests: number | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name?: string
          permissions?: string[] | null
          total_requests?: number | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          permissions?: string[] | null
          total_requests?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate_limits: {
        Row: {
          consecutive_errors: number | null
          day_count: number | null
          day_reset_at: string | null
          hour_count: number | null
          hour_reset_at: string | null
          id: string
          is_throttled: boolean | null
          minute_count: number | null
          minute_reset_at: string | null
          month_count: number | null
          month_reset_at: string | null
          throttled_until: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          consecutive_errors?: number | null
          day_count?: number | null
          day_reset_at?: string | null
          hour_count?: number | null
          hour_reset_at?: string | null
          id?: string
          is_throttled?: boolean | null
          minute_count?: number | null
          minute_reset_at?: string | null
          month_count?: number | null
          month_reset_at?: string | null
          throttled_until?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          consecutive_errors?: number | null
          day_count?: number | null
          day_reset_at?: string | null
          hour_count?: number | null
          hour_reset_at?: string | null
          id?: string
          is_throttled?: boolean | null
          minute_count?: number | null
          minute_reset_at?: string | null
          month_count?: number | null
          month_reset_at?: string | null
          throttled_until?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_rate_limits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_usage_daily: {
        Row: {
          api_key_id: string | null
          avg_latency_ms: number | null
          error_count: number | null
          id: number
          model: string
          p95_latency_ms: number | null
          provider: string
          request_count: number | null
          success_count: number | null
          total_input_tokens: number | null
          total_output_tokens: number | null
          total_tokens: number | null
          usage_date: string
          user_id: string
        }
        Insert: {
          api_key_id?: string | null
          avg_latency_ms?: number | null
          error_count?: number | null
          id?: never
          model: string
          p95_latency_ms?: number | null
          provider?: string
          request_count?: number | null
          success_count?: number | null
          total_input_tokens?: number | null
          total_output_tokens?: number | null
          total_tokens?: number | null
          usage_date?: string
          user_id: string
        }
        Update: {
          api_key_id?: string | null
          avg_latency_ms?: number | null
          error_count?: number | null
          id?: never
          model?: string
          p95_latency_ms?: number | null
          provider?: string
          request_count?: number | null
          success_count?: number | null
          total_input_tokens?: number | null
          total_output_tokens?: number | null
          total_tokens?: number | null
          usage_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_daily_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_usage_daily_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_usage_logs: {
        Row: {
          api_key_id: string
          country_code: string | null
          created_at: string | null
          endpoint: string
          error_message: string | null
          error_type: string | null
          id: number
          input_tokens: number | null
          ip_address: string | null
          is_stream: boolean | null
          latency_ms: number | null
          model: string
          output_tokens: number | null
          provider: string
          status_code: number
          total_tokens: number | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          api_key_id: string
          country_code?: string | null
          created_at?: string | null
          endpoint: string
          error_message?: string | null
          error_type?: string | null
          id?: never
          input_tokens?: number | null
          ip_address?: string | null
          is_stream?: boolean | null
          latency_ms?: number | null
          model: string
          output_tokens?: number | null
          provider?: string
          status_code?: number
          total_tokens?: number | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          api_key_id?: string
          country_code?: string | null
          created_at?: string | null
          endpoint?: string
          error_message?: string | null
          error_type?: string | null
          id?: never
          input_tokens?: number | null
          ip_address?: string | null
          is_stream?: boolean | null
          latency_ms?: number | null
          model?: string
          output_tokens?: number | null
          provider?: string
          status_code?: number
          total_tokens?: number | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_usage_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used: boolean
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used?: boolean
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used?: boolean
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      blacklisted_users: {
        Row: {
          blacklisted_by: string | null
          created_at: string | null
          id: string
          page_id: string
          reason: string | null
          timeout_until: string | null
          user_psid: string
        }
        Insert: {
          blacklisted_by?: string | null
          created_at?: string | null
          id?: string
          page_id: string
          reason?: string | null
          timeout_until?: string | null
          user_psid: string
        }
        Update: {
          blacklisted_by?: string | null
          created_at?: string | null
          id?: string
          page_id?: string
          reason?: string | null
          timeout_until?: string | null
          user_psid?: string
        }
        Relationships: [
          {
            foreignKeyName: "blacklisted_users_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      built_in_scope_defaults: {
        Row: {
          created_at: string
          default_scope: string
          id: string
          resource_id: string
          resource_name: string | null
          resource_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_scope?: string
          id?: string
          resource_id: string
          resource_name?: string | null
          resource_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_scope?: string
          id?: string
          resource_id?: string
          resource_name?: string | null
          resource_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      chat_logs: {
        Row: {
          id: string
          message: string
          message_id: string | null
          metadata: Json | null
          page_id: string
          role: string
          sentiment: string | null
          skills_used: string | null
          timestamp: string | null
          tools_used: string | null
          user_reaction: string | null
          user_sender_id: string
        }
        Insert: {
          id?: string
          message: string
          message_id?: string | null
          metadata?: Json | null
          page_id: string
          role: string
          sentiment?: string | null
          skills_used?: string | null
          timestamp?: string | null
          tools_used?: string | null
          user_reaction?: string | null
          user_sender_id: string
        }
        Update: {
          id?: string
          message?: string
          message_id?: string | null
          metadata?: Json | null
          page_id?: string
          role?: string
          sentiment?: string | null
          skills_used?: string | null
          timestamp?: string | null
          tools_used?: string | null
          user_reaction?: string | null
          user_sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_logs_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      chatbot_settings: {
        Row: {
          auto_blacklist_enabled: boolean | null
          chatbot_active: boolean | null
          conversation_style: string | null
          created_at: string | null
          id: string
          is_custom_prompt_enabled: boolean | null
          page_id: string
          preferred_language: string | null
          system_prompt_custom: string | null
          temperature: number | null
          updated_at: string | null
        }
        Insert: {
          auto_blacklist_enabled?: boolean | null
          chatbot_active?: boolean | null
          conversation_style?: string | null
          created_at?: string | null
          id?: string
          is_custom_prompt_enabled?: boolean | null
          page_id: string
          preferred_language?: string | null
          system_prompt_custom?: string | null
          temperature?: number | null
          updated_at?: string | null
        }
        Update: {
          auto_blacklist_enabled?: boolean | null
          chatbot_active?: boolean | null
          conversation_style?: string | null
          created_at?: string | null
          id?: string
          is_custom_prompt_enabled?: boolean | null
          page_id?: string
          preferred_language?: string | null
          system_prompt_custom?: string | null
          temperature?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_settings_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: true
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      dashboard_agent_logs: {
        Row: {
          content: string
          created_at: string | null
          id: string
          media_urls: string[] | null
          metadata: Json | null
          page_id: string | null
          profile_id: string
          role: string
          skills_used: string[] | null
          tools_used: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          media_urls?: string[] | null
          metadata?: Json | null
          page_id?: string | null
          profile_id: string
          role: string
          skills_used?: string[] | null
          tools_used?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          media_urls?: string[] | null
          metadata?: Json | null
          page_id?: string | null
          profile_id?: string
          role?: string
          skills_used?: string[] | null
          tools_used?: string | null
        }
        Relationships: []
      }
      edge_mcp: {
        Row: {
          built_in: boolean | null
          config: Json
          created_at: string
          description: string | null
          display_name: string
          id: string
          overview: Json | null
          quick_rules: Json | null
          setup_steps: Json | null
          tool_name: string
          updated_at: string
        }
        Insert: {
          built_in?: boolean | null
          config?: Json
          created_at?: string
          description?: string | null
          display_name: string
          id?: string
          overview?: Json | null
          quick_rules?: Json | null
          setup_steps?: Json | null
          tool_name: string
          updated_at?: string
        }
        Update: {
          built_in?: boolean | null
          config?: Json
          created_at?: string
          description?: string | null
          display_name?: string
          id?: string
          overview?: Json | null
          quick_rules?: Json | null
          setup_steps?: Json | null
          tool_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      facebook_page_insights: {
        Row: {
          messenger_users: Json
          page_id: string
          protocol_anti_spam: number
          protocol_urgence: number
          protocol_utilization: Json | null
          sentiment_negative: number
          sentiment_neutral: number
          sentiment_positive: number
          tools_utilization: Json
          topics_distribution: Json | null
          total_ai_messages: number
          unique_users_count: number
          updated_at: string
        }
        Insert: {
          messenger_users?: Json
          page_id: string
          protocol_anti_spam?: number
          protocol_urgence?: number
          protocol_utilization?: Json | null
          sentiment_negative?: number
          sentiment_neutral?: number
          sentiment_positive?: number
          tools_utilization?: Json
          topics_distribution?: Json | null
          total_ai_messages?: number
          unique_users_count?: number
          updated_at?: string
        }
        Update: {
          messenger_users?: Json
          page_id?: string
          protocol_anti_spam?: number
          protocol_urgence?: number
          protocol_utilization?: Json | null
          sentiment_negative?: number
          sentiment_neutral?: number
          sentiment_positive?: number
          tools_utilization?: Json
          topics_distribution?: Json | null
          total_ai_messages?: number
          unique_users_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facebook_page_insights_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: true
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      facebook_pages: {
        Row: {
          about: string | null
          access_token: string
          bio: string | null
          bot_active: boolean | null
          category: string | null
          category_list: Json | null
          company_overview: string | null
          cover_url: string | null
          created_at: string | null
          description: string | null
          emails: Json | null
          fan_count: number | null
          feed_cache: Json | null
          followers_count: number | null
          founded: string | null
          general_info: string | null
          hours: Json | null
          id: string
          is_published: boolean | null
          is_verified: boolean | null
          link: string | null
          location: Json | null
          mission: string | null
          overall_star_rating: number | null
          page_id: string
          page_name: string | null
          phone: string | null
          picture_url: string | null
          rating_count: number | null
          single_line_address: string | null
          talking_about_count: number | null
          updated_at: string | null
          user_id: string
          username: string | null
          verification_status: string | null
          website: string | null
          were_here_count: number | null
          whatsapp_number: string | null
        }
        Insert: {
          about?: string | null
          access_token: string
          bio?: string | null
          bot_active?: boolean | null
          category?: string | null
          category_list?: Json | null
          company_overview?: string | null
          cover_url?: string | null
          created_at?: string | null
          description?: string | null
          emails?: Json | null
          fan_count?: number | null
          feed_cache?: Json | null
          followers_count?: number | null
          founded?: string | null
          general_info?: string | null
          hours?: Json | null
          id?: string
          is_published?: boolean | null
          is_verified?: boolean | null
          link?: string | null
          location?: Json | null
          mission?: string | null
          overall_star_rating?: number | null
          page_id: string
          page_name?: string | null
          phone?: string | null
          picture_url?: string | null
          rating_count?: number | null
          single_line_address?: string | null
          talking_about_count?: number | null
          updated_at?: string | null
          user_id: string
          username?: string | null
          verification_status?: string | null
          website?: string | null
          were_here_count?: number | null
          whatsapp_number?: string | null
        }
        Update: {
          about?: string | null
          access_token?: string
          bio?: string | null
          bot_active?: boolean | null
          category?: string | null
          category_list?: Json | null
          company_overview?: string | null
          cover_url?: string | null
          created_at?: string | null
          description?: string | null
          emails?: Json | null
          fan_count?: number | null
          feed_cache?: Json | null
          followers_count?: number | null
          founded?: string | null
          general_info?: string | null
          hours?: Json | null
          id?: string
          is_published?: boolean | null
          is_verified?: boolean | null
          link?: string | null
          location?: Json | null
          mission?: string | null
          overall_star_rating?: number | null
          page_id?: string
          page_name?: string | null
          phone?: string | null
          picture_url?: string | null
          rating_count?: number | null
          single_line_address?: string | null
          talking_about_count?: number | null
          updated_at?: string | null
          user_id?: string
          username?: string | null
          verification_status?: string | null
          website?: string | null
          were_here_count?: number | null
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      instagram_profiles: {
        Row: {
          access_token: string
          bot_active: boolean | null
          created_at: string | null
          followers_count: number | null
          ig_account_id: string
          media_count: number | null
          name: string | null
          profile_picture_url: string | null
          token_expires_at: string | null
          updated_at: string | null
          user_id: string | null
          username: string
        }
        Insert: {
          access_token: string
          bot_active?: boolean | null
          created_at?: string | null
          followers_count?: number | null
          ig_account_id: string
          media_count?: number | null
          name?: string | null
          profile_picture_url?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_id?: string | null
          username: string
        }
        Update: {
          access_token?: string
          bot_active?: boolean | null
          created_at?: string | null
          followers_count?: number | null
          ig_account_id?: string
          media_count?: number | null
          name?: string | null
          profile_picture_url?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
          user_id?: string | null
          username?: string
        }
        Relationships: []
      }
      key_rotation_logs: {
        Row: {
          agent: string
          created_at: string
          id: number
          log_entry: string
        }
        Insert: {
          agent: string
          created_at?: string
          id?: never
          log_entry: string
        }
        Update: {
          agent?: string
          created_at?: string
          id?: never
          log_entry?: string
        }
        Relationships: []
      }
      message_processing_status: {
        Row: {
          last_message_id: string | null
          psid: string
          status: string
          updated_at: string | null
        }
        Insert: {
          last_message_id?: string | null
          psid: string
          status: string
          updated_at?: string | null
        }
        Update: {
          last_message_id?: string | null
          psid?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      messenger_engagement_state: {
        Row: {
          conversation_status: string | null
          converted_at: string | null
          finished_at: string | null
          follow_up_count: number | null
          id: string
          last_follow_up_at: string | null
          last_message_at: string | null
          last_read_at: string | null
          last_read_watermark: number | null
          page_id: string
          sender_id: string
          status_reason: string | null
          updated_at: string | null
        }
        Insert: {
          conversation_status?: string | null
          converted_at?: string | null
          finished_at?: string | null
          follow_up_count?: number | null
          id?: string
          last_follow_up_at?: string | null
          last_message_at?: string | null
          last_read_at?: string | null
          last_read_watermark?: number | null
          page_id: string
          sender_id: string
          status_reason?: string | null
          updated_at?: string | null
        }
        Update: {
          conversation_status?: string | null
          converted_at?: string | null
          finished_at?: string | null
          follow_up_count?: number | null
          id?: string
          last_follow_up_at?: string | null
          last_message_at?: string | null
          last_read_at?: string | null
          last_read_watermark?: number | null
          page_id?: string
          sender_id?: string
          status_reason?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      newsletter_rate_limits: {
        Row: {
          attempted_at: string
          ip_address: string
        }
        Insert: {
          attempted_at?: string
          ip_address: string
        }
        Update: {
          attempted_at?: string
          ip_address?: string
        }
        Relationships: []
      }
      newsletter_subscriptions: {
        Row: {
          confirmation_email_attempts: number
          confirmation_email_claimed_at: string | null
          confirmation_email_status: string
          confirmation_sent_at: string | null
          created_at: string
          email: string
          id: string
          last_email_error: string | null
          launch_notified_at: string | null
          resend_email_id: string | null
          source: string
        }
        Insert: {
          confirmation_email_attempts?: number
          confirmation_email_claimed_at?: string | null
          confirmation_email_status?: string
          confirmation_sent_at?: string | null
          created_at?: string
          email: string
          id?: string
          last_email_error?: string | null
          launch_notified_at?: string | null
          resend_email_id?: string | null
          source?: string
        }
        Update: {
          confirmation_email_attempts?: number
          confirmation_email_claimed_at?: string | null
          confirmation_email_status?: string
          confirmation_sent_at?: string | null
          created_at?: string
          email?: string
          id?: string
          last_email_error?: string | null
          launch_notified_at?: string | null
          resend_email_id?: string | null
          source?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          created_at: string | null
          dnd_enabled: boolean | null
          dnd_until: string | null
          email_billing: boolean
          email_enabled: boolean | null
          email_insights: boolean | null
          email_messages: boolean | null
          email_protocols: boolean | null
          email_system: boolean | null
          email_tools: boolean | null
          enabled: boolean | null
          id: string
          in_app_billing: boolean
          in_app_insights: boolean | null
          in_app_messages: boolean | null
          in_app_protocols: boolean | null
          in_app_system: boolean | null
          in_app_tools: boolean | null
          sound_enabled: boolean | null
          updated_at: string | null
          user_id: string
          weekly_digest_day: string | null
          weekly_digest_enabled: boolean | null
        }
        Insert: {
          created_at?: string | null
          dnd_enabled?: boolean | null
          dnd_until?: string | null
          email_billing?: boolean
          email_enabled?: boolean | null
          email_insights?: boolean | null
          email_messages?: boolean | null
          email_protocols?: boolean | null
          email_system?: boolean | null
          email_tools?: boolean | null
          enabled?: boolean | null
          id?: string
          in_app_billing?: boolean
          in_app_insights?: boolean | null
          in_app_messages?: boolean | null
          in_app_protocols?: boolean | null
          in_app_system?: boolean | null
          in_app_tools?: boolean | null
          sound_enabled?: boolean | null
          updated_at?: string | null
          user_id: string
          weekly_digest_day?: string | null
          weekly_digest_enabled?: boolean | null
        }
        Update: {
          created_at?: string | null
          dnd_enabled?: boolean | null
          dnd_until?: string | null
          email_billing?: boolean
          email_enabled?: boolean | null
          email_insights?: boolean | null
          email_messages?: boolean | null
          email_protocols?: boolean | null
          email_system?: boolean | null
          email_tools?: boolean | null
          enabled?: boolean | null
          id?: string
          in_app_billing?: boolean
          in_app_insights?: boolean | null
          in_app_messages?: boolean | null
          in_app_protocols?: boolean | null
          in_app_system?: boolean | null
          in_app_tools?: boolean | null
          sound_enabled?: boolean | null
          updated_at?: string | null
          user_id?: string
          weekly_digest_day?: string | null
          weekly_digest_enabled?: boolean | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_data: Json | null
          action_url: string | null
          body: string
          category: string
          created_at: string | null
          group_count: number | null
          group_key: string | null
          id: string
          is_dismissed: boolean | null
          is_read: boolean | null
          page_id: string | null
          read_at: string | null
          sender_avatar: string | null
          sender_name: string | null
          sender_psid: string | null
          severity: string
          title: string
          type: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          action_data?: Json | null
          action_url?: string | null
          body: string
          category: string
          created_at?: string | null
          group_count?: number | null
          group_key?: string | null
          id?: string
          is_dismissed?: boolean | null
          is_read?: boolean | null
          page_id?: string | null
          read_at?: string | null
          sender_avatar?: string | null
          sender_name?: string | null
          sender_psid?: string | null
          severity?: string
          title: string
          type: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          action_data?: Json | null
          action_url?: string | null
          body?: string
          category?: string
          created_at?: string | null
          group_count?: number | null
          group_key?: string | null
          id?: string
          is_dismissed?: boolean | null
          is_read?: boolean | null
          page_id?: string | null
          read_at?: string | null
          sender_avatar?: string | null
          sender_name?: string | null
          sender_psid?: string | null
          severity?: string
          title?: string
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      password_resets: {
        Row: {
          attempts: number | null
          created_at: string | null
          email: string
          expires_at: string
          id: string
          session_token: string
          user_id: string
          verification_code: string
        }
        Insert: {
          attempts?: number | null
          created_at?: string | null
          email: string
          expires_at?: string
          id?: string
          session_token: string
          user_id: string
          verification_code: string
        }
        Update: {
          attempts?: number | null
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          session_token?: string
          user_id?: string
          verification_code?: string
        }
        Relationships: []
      }
      payment_history: {
        Row: {
          amount: number
          chargily_checkout_id: string | null
          created_at: string | null
          id: string
          metadata: Json | null
          paid_at: string | null
          payment_method: string | null
          plan_id: string
          status: string
          user_id: string
        }
        Insert: {
          amount: number
          chargily_checkout_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          paid_at?: string | null
          payment_method?: string | null
          plan_id: string
          status?: string
          user_id: string
        }
        Update: {
          amount?: number
          chargily_checkout_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          paid_at?: string | null
          payment_method?: string | null
          plan_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_history_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_registrations: {
        Row: {
          attempts: number | null
          created_at: string
          email: string
          expires_at: string
          full_name: string | null
          id: string
          password_hash: string
          session_token: string | null
          verification_code: string
        }
        Insert: {
          attempts?: number | null
          created_at?: string
          email: string
          expires_at?: string
          full_name?: string | null
          id?: string
          password_hash: string
          session_token?: string | null
          verification_code: string
        }
        Update: {
          attempts?: number | null
          created_at?: string
          email?: string
          expires_at?: string
          full_name?: string | null
          id?: string
          password_hash?: string
          session_token?: string | null
          verification_code?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          agent_skills_limits: Json | null
          benefits: Json | null
          billing_cycle: string
          created_at: string
          id: string
          is_active: boolean
          max_active_protocols: number | null
          max_active_tools: number | null
          max_integrations: number | null
          monthly_token_limit: number | null
          name: string
          price: number
        }
        Insert: {
          agent_skills_limits?: Json | null
          benefits?: Json | null
          billing_cycle?: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_active_protocols?: number | null
          max_active_tools?: number | null
          max_integrations?: number | null
          monthly_token_limit?: number | null
          name: string
          price?: number
        }
        Update: {
          agent_skills_limits?: Json | null
          benefits?: Json | null
          billing_cycle?: string
          created_at?: string
          id?: string
          is_active?: boolean
          max_active_protocols?: number | null
          max_active_tools?: number | null
          max_integrations?: number | null
          monthly_token_limit?: number | null
          name?: string
          price?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          auto_renew: boolean
          avatar_url: string | null
          banner_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          phone: string | null
          plan_id: string
          updated_at: string
          user_type: string
        }
        Insert: {
          auto_renew?: boolean
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          phone?: string | null
          plan_id?: string
          updated_at?: string
          user_type?: string
        }
        Update: {
          auto_renew?: boolean
          avatar_url?: string | null
          banner_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          plan_id?: string
          updated_at?: string
          user_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_logs: {
        Row: {
          action_type: string
          created_at: string | null
          id: string
          metadata: Json | null
          page_id: string
          protocol_type: string
          reason: string | null
          sender_id: string
          severity: string
        }
        Insert: {
          action_type: string
          created_at?: string | null
          id?: string
          metadata?: Json | null
          page_id: string
          protocol_type: string
          reason?: string | null
          sender_id: string
          severity: string
        }
        Update: {
          action_type?: string
          created_at?: string | null
          id?: string
          metadata?: Json | null
          page_id?: string
          protocol_type?: string
          reason?: string | null
          sender_id?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "protocol_logs_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "facebook_pages"
            referencedColumns: ["page_id"]
          },
        ]
      }
      protocols: {
        Row: {
          anti_spam: Json | null
          anticipatory_soul: Json | null
          comment_bridge: Json | null
          created_at: string | null
          engagement: Json | null
          id: string
          page_id: string
          updated_at: string | null
          urgence: Json | null
          user_id: string
          voice: Json | null
        }
        Insert: {
          anti_spam?: Json | null
          anticipatory_soul?: Json | null
          comment_bridge?: Json | null
          created_at?: string | null
          engagement?: Json | null
          id?: string
          page_id: string
          updated_at?: string | null
          urgence?: Json | null
          user_id: string
          voice?: Json | null
        }
        Update: {
          anti_spam?: Json | null
          anticipatory_soul?: Json | null
          comment_bridge?: Json | null
          created_at?: string | null
          engagement?: Json | null
          id?: string
          page_id?: string
          updated_at?: string | null
          urgence?: Json | null
          user_id?: string
          voice?: Json | null
        }
        Relationships: []
      }
      provider_accounts: {
        Row: {
          created_at: string
          credentials: Json
          id: string
          label: string
          last_error: string | null
          last_used_at: string | null
          priority: number
          provider: string
          request_count: number
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          credentials?: Json
          id?: string
          label?: string
          last_error?: string | null
          last_used_at?: string | null
          priority?: number
          provider: string
          request_count?: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          credentials?: Json
          id?: string
          label?: string
          last_error?: string | null
          last_used_at?: string | null
          priority?: number
          provider?: string
          request_count?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      proxy_cookies: {
        Row: {
          consecutive_failures: number | null
          cookies: Json
          created_at: string | null
          id: string
          label: string
          last_probe: string | null
          last_rotated: string | null
          notes: string | null
          priority: number | null
          probe_success: boolean | null
          provider: string
          status: string
          updated_at: string | null
        }
        Insert: {
          consecutive_failures?: number | null
          cookies: Json
          created_at?: string | null
          id?: string
          label: string
          last_probe?: string | null
          last_rotated?: string | null
          notes?: string | null
          priority?: number | null
          probe_success?: boolean | null
          provider?: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          consecutive_failures?: number | null
          cookies?: Json
          created_at?: string | null
          id?: string
          label?: string
          last_probe?: string | null
          last_rotated?: string | null
          notes?: string | null
          priority?: number | null
          probe_success?: boolean | null
          provider?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      subagent_runs: {
        Row: {
          budget: Json
          budget_used: Json
          completed_at: string | null
          created_at: string
          id: string
          initial_task: string
          logs: Json | null
          name: string
          page_id: string | null
          profile_id: string
          report: string | null
          status: Database["public"]["Enums"]["subagent_status"]
          system_instruction: string
          tool_access: string[] | null
          updated_at: string
        }
        Insert: {
          budget?: Json
          budget_used?: Json
          completed_at?: string | null
          created_at?: string
          id?: string
          initial_task: string
          logs?: Json | null
          name: string
          page_id?: string | null
          profile_id: string
          report?: string | null
          status?: Database["public"]["Enums"]["subagent_status"]
          system_instruction: string
          tool_access?: string[] | null
          updated_at?: string
        }
        Update: {
          budget?: Json
          budget_used?: Json
          completed_at?: string | null
          created_at?: string
          id?: string
          initial_task?: string
          logs?: Json | null
          name?: string
          page_id?: string | null
          profile_id?: string
          report?: string | null
          status?: Database["public"]["Enums"]["subagent_status"]
          system_instruction?: string
          tool_access?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          auto_renew: boolean
          created_at: string
          expires_at: string | null
          id: string
          plan_id: string
          started_at: string
          status: string
          user_id: string
        }
        Insert: {
          auto_renew?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id?: string
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id?: string
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      token_usage: {
        Row: {
          call_count: number
          created_at: string
          id: number
          input_tokens: number
          metadata: Json | null
          output_tokens: number
          page_id: string | null
          source: string
          total_tokens: number
          usage_date: string
          user_id: string
        }
        Insert: {
          call_count?: number
          created_at?: string
          id?: never
          input_tokens?: number
          metadata?: Json | null
          output_tokens?: number
          page_id?: string | null
          source: string
          total_tokens?: number
          usage_date?: string
          user_id: string
        }
        Update: {
          call_count?: number
          created_at?: string
          id?: never
          input_tokens?: number
          metadata?: Json | null
          output_tokens?: number
          page_id?: string | null
          source?: string
          total_tokens?: number
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      tool_approval_queue: {
        Row: {
          ai_reason: string
          created_at: string
          id: string
          page_id: string
          profile_id: string
          provider_name: string
          sender_name: string | null
          sender_psid: string
          status: string
          tool_args: Json
          tool_name: string
        }
        Insert: {
          ai_reason?: string
          created_at?: string
          id?: string
          page_id: string
          profile_id: string
          provider_name: string
          sender_name?: string | null
          sender_psid: string
          status?: string
          tool_args?: Json
          tool_name: string
        }
        Update: {
          ai_reason?: string
          created_at?: string
          id?: string
          page_id?: string
          profile_id?: string
          provider_name?: string
          sender_name?: string | null
          sender_psid?: string
          status?: string
          tool_args?: Json
          tool_name?: string
        }
        Relationships: []
      }
      two_factor_auth: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          secret: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          secret: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          secret?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_agent_config: {
        Row: {
          active_mcp: Json | null
          active_skills: Json
          created_at: string
          id: string
          profile_id: string
          updated_at: string
        }
        Insert: {
          active_mcp?: Json | null
          active_skills?: Json
          created_at?: string
          id?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          active_mcp?: Json | null
          active_skills?: Json
          created_at?: string
          id?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_user_config_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_custom_skills: {
        Row: {
          category: string
          created_at: string
          description: string | null
          file_manifest: Json
          id: string
          name: string
          status: string
          total_size_bytes: number
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          file_manifest?: Json
          id?: string
          name: string
          status?: string
          total_size_bytes?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          file_manifest?: Json
          id?: string
          name?: string
          status?: string
          total_size_bytes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_message_lock: {
        Args: { p_message_mid: string; p_psid: string }
        Returns: boolean
      }
      check_token_budget: {
        Args: { p_user_id: string }
        Returns: {
          billing_cycle_end: string
          billing_cycle_start: string
          is_exceeded: boolean
          monthly_limit: number
          remaining_tokens: number
          used_tokens: number
        }[]
      }
      cleanup_old_chat_messages: {
        Args: { p_limit: number; p_page_id: string; p_sender_id: string }
        Returns: undefined
      }
      cleanup_old_message_locks: { Args: never; Returns: undefined }
      get_ai_messages_by_bucket: {
        Args: {
          p_bucket: string
          p_end_date: string
          p_start_date: string
          p_user_id: string
        }
        Returns: {
          bucket: string
          msg_count: number
        }[]
      }
      get_sentiment_counts: { Args: { p_page_id: string }; Returns: Json }
      get_token_usage_by_bucket: {
        Args: {
          p_bucket: string
          p_end_date: string
          p_start_date: string
          p_user_id: string
        }
        Returns: {
          bucket: string
          call_count: number
          input_tokens: number
          output_tokens: number
          total_tokens: number
        }[]
      }
      increment_api_key_usage: { Args: { key_id: string }; Returns: undefined }
      increment_consecutive_errors: {
        Args: { p_user_id: string }
        Returns: number
      }
      insert_newsletter_subscription: {
        Args: { p_email: string; p_ip?: string; p_source?: string }
        Returns: Json
      }
      renew_subscription: {
        Args: {
          p_new_expires_at: string
          p_old_sub_id: string
          p_plan_id: string
          p_user_id: string
        }
        Returns: string
      }
      upsert_token_usage: {
        Args: {
          p_input_tokens?: number
          p_metadata?: Json
          p_output_tokens?: number
          p_page_id?: string
          p_source: string
          p_total_tokens?: number
          p_user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      subagent_status:
        | "pending"
        | "running"
        | "completed"
        | "failed"
        | "timeout"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      subagent_status: ["pending", "running", "completed", "failed", "timeout"],
    },
  },
} as const
