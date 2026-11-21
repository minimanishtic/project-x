
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "agent_runs": {
                  Row: {
                    "agent": string,"campaign_id": string | null,"cost_usd": number,"created_at": string,"critic_passed_first": boolean | null,"critic_score": number | null,"engine_version_id": string | null,"id": string,"input_cut_chars": number,"input_hash": string,"output_json": Json | null,"prompt_version": string,"search_errors": (string)[],"trace_id": string | null,"updated_at": string,"user_id": string | null,"web_searches": number
                  }
                  Insert: {
                    "agent": string,"campaign_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"critic_passed_first"?: boolean | null,"critic_score"?: number | null,"engine_version_id"?: string | null,"id"?: string,"input_cut_chars"?: number,"input_hash": string,"output_json"?: Json | null,"prompt_version": string,"search_errors"?: (string)[],"trace_id"?: string | null,"updated_at"?: string,"user_id"?: string | null,"web_searches"?: number
                  }
                  Update: {
                    "agent"?: string,"campaign_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"critic_passed_first"?: boolean | null,"critic_score"?: number | null,"engine_version_id"?: string | null,"id"?: string,"input_cut_chars"?: number,"input_hash"?: string,"output_json"?: Json | null,"prompt_version"?: string,"search_errors"?: (string)[],"trace_id"?: string | null,"updated_at"?: string,"user_id"?: string | null,"web_searches"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_runs_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_runs_engine_version_id_fkey"
      columns: ["engine_version_id"]
isOneToOne: false
      referencedRelation: "engine_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value_json": NonNullable<Json>
                  }
                  Insert: {
                    "key": string,"updated_at"?: string,"value_json": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value_json"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"applications": {
                  Row: {
                    "created_at": string,"id": string,"role_id": string,"status": string,"status_changed_at": string,"updated_at": string,"user_company_id": string,"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"role_id": string,"status"?: string,"status_changed_at"?: string,"updated_at"?: string,"user_company_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role_id"?: string,"status"?: string,"status_changed_at"?: string,"updated_at"?: string,"user_company_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "applications_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_user_company_id_fkey"
      columns: ["user_company_id"]
isOneToOne: false
      referencedRelation: "user_companies"
      referencedColumns: ["id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "body_json": NonNullable<Json>,"created_at": string,"engine_version_id": string | null,"file_path": string | null,"id": string,"prompt_version": string,"released_to_user": boolean,"status": string,"template_id": string,"updated_at": string,"user_company_id": string,"version": number
                  }
                  Insert: {
                    "body_json": NonNullable<Json>,"created_at"?: string,"engine_version_id"?: string | null,"file_path"?: string | null,"id"?: string,"prompt_version": string,"released_to_user"?: boolean,"status"?: string,"template_id": string,"updated_at"?: string,"user_company_id": string,"version"?: number
                  }
                  Update: {
                    "body_json"?: NonNullable<Json>,"created_at"?: string,"engine_version_id"?: string | null,"file_path"?: string | null,"id"?: string,"prompt_version"?: string,"released_to_user"?: boolean,"status"?: string,"template_id"?: string,"updated_at"?: string,"user_company_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_engine_version_id_fkey"
      columns: ["engine_version_id"]
isOneToOne: false
      referencedRelation: "engine_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_user_company_id_fkey"
      columns: ["user_company_id"]
isOneToOne: false
      referencedRelation: "user_companies"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"after_json": Json | null,"before_json": Json | null,"created_at": string,"entity": string,"entity_id": string | null,"id": string,"subject_user_id": string | null,"updated_at": string
                  }
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after_json"?: Json | null,"before_json"?: Json | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: string,"subject_user_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after_json"?: Json | null,"before_json"?: Json | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: string,"subject_user_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"campaigns": {
                  Row: {
                    "budget_usd": number,"caps_json": NonNullable<Json>,"counters_json": NonNullable<Json>,"created_at": string,"cycle_end": string | null,"cycle_start": string,"engine_version_id": string | null,"id": string,"paused_reason": string | null,"payment_token_id": string | null,"resume_state": string | null,"run_id": string | null,"run_started_at": string,"state": string,"updated_at": string,"user_id": string
                  }
                  Insert: {
                    "budget_usd"?: number,"caps_json"?: NonNullable<Json>,"counters_json"?: NonNullable<Json>,"created_at"?: string,"cycle_end"?: string | null,"cycle_start"?: string,"engine_version_id"?: string | null,"id"?: string,"paused_reason"?: string | null,"payment_token_id"?: string | null,"resume_state"?: string | null,"run_id"?: string | null,"run_started_at"?: string,"state"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "budget_usd"?: number,"caps_json"?: NonNullable<Json>,"counters_json"?: NonNullable<Json>,"created_at"?: string,"cycle_end"?: string | null,"cycle_start"?: string,"engine_version_id"?: string | null,"id"?: string,"paused_reason"?: string | null,"payment_token_id"?: string | null,"resume_state"?: string | null,"run_id"?: string | null,"run_started_at"?: string,"state"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_engine_version_id_fkey"
      columns: ["engine_version_id"]
isOneToOne: false
      referencedRelation: "engine_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "ats_provider": string,"ats_slug": string | null,"brief_json": Json | null,"brief_refreshed_at": string | null,"careers_url": string | null,"created_at": string,"domain": string,"hq": string | null,"hq_country": string | null,"id": string,"markets": (string)[],"name": string,"size": string | null,"stage": string | null,"updated_at": string
                  }
                  Insert: {
                    "ats_provider"?: string,"ats_slug"?: string | null,"brief_json"?: Json | null,"brief_refreshed_at"?: string | null,"careers_url"?: string | null,"created_at"?: string,"domain": string,"hq"?: string | null,"hq_country"?: string | null,"id"?: string,"markets"?: (string)[],"name": string,"size"?: string | null,"stage"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "ats_provider"?: string,"ats_slug"?: string | null,"brief_json"?: Json | null,"brief_refreshed_at"?: string | null,"careers_url"?: string | null,"created_at"?: string,"domain"?: string,"hq"?: string | null,"hq_country"?: string | null,"id"?: string,"markets"?: (string)[],"name"?: string,"size"?: string | null,"stage"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"company_signals": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"observed_at": string,"source_url": string,"type": string,"updated_at": string,"value_json": NonNullable<Json>,"weight": number | null
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"observed_at": string,"source_url": string,"type": string,"updated_at"?: string,"value_json"?: NonNullable<Json>,"weight"?: number | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"observed_at"?: string,"source_url"?: string,"type"?: string,"updated_at"?: string,"value_json"?: NonNullable<Json>,"weight"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_signals_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_touches": {
                  Row: {
                    "company_id": string,"contact_id": string,"created_at": string,"id": string,"touched_at": string,"updated_at": string,"user_id": string | null
                  }
                  Insert: {
                    "company_id": string,"contact_id": string,"created_at"?: string,"id"?: string,"touched_at"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"contact_id"?: string,"created_at"?: string,"id"?: string,"touched_at"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_touches_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contact_touches_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string | null,"email_status": string | null,"enriched_at": string | null,"id": string,"linkedin_url": string | null,"name": string,"source": string,"source_ref": string | null,"title": string,"updated_at": string
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"email"?: string | null,"email_status"?: string | null,"enriched_at"?: string | null,"id"?: string,"linkedin_url"?: string | null,"name": string,"source"?: string,"source_ref"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string | null,"email_status"?: string | null,"enriched_at"?: string | null,"id"?: string,"linkedin_url"?: string | null,"name"?: string,"source"?: string,"source_ref"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"draft_edits": {
                  Row: {
                    "after_text": string,"before_text": string,"created_at": string,"diff_json": NonNullable<Json>,"entity": string,"entity_id": string,"id": string,"updated_at": string,"user_id": string
                  }
                  Insert: {
                    "after_text": string,"before_text": string,"created_at"?: string,"diff_json": NonNullable<Json>,"entity": string,"entity_id": string,"id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "after_text"?: string,"before_text"?: string,"created_at"?: string,"diff_json"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"engine_reviews": {
                  Row: {
                    "content_hash": string,"created_at": string,"engine_version": string,"function": string,"id": string,"item_key": string,"note": string,"reviewed_at": string,"reviewed_by": string | null,"status": string,"updated_at": string
                  }
                  Insert: {
                    "content_hash": string,"created_at"?: string,"engine_version": string,"function": string,"id"?: string,"item_key": string,"note"?: string,"reviewed_at"?: string,"reviewed_by"?: string | null,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "content_hash"?: string,"created_at"?: string,"engine_version"?: string,"function"?: string,"id"?: string,"item_key"?: string,"note"?: string,"reviewed_at"?: string,"reviewed_by"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"engine_versions": {
                  Row: {
                    "config_json": NonNullable<Json>,"created_at": string,"eval_score": number | null,"function": string,"id": string,"released_at": string | null,"semver": string,"status": string,"updated_at": string
                  }
                  Insert: {
                    "config_json": NonNullable<Json>,"created_at"?: string,"eval_score"?: number | null,"function": string,"id"?: string,"released_at"?: string | null,"semver": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "config_json"?: NonNullable<Json>,"created_at"?: string,"eval_score"?: number | null,"function"?: string,"id"?: string,"released_at"?: string | null,"semver"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"props_json": NonNullable<Json>,"updated_at": string,"user_id": string | null
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"props_json"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"props_json"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"gates": {
                  Row: {
                    "campaign_id": string,"created_at": string,"data_json": Json | null,"decided_at": string | null,"decision_json": Json | null,"id": string,"kind": string,"ready_at": string | null,"reminded_24h_at": string | null,"reminded_72h_at": string | null,"resumed_at": string | null,"status": string,"token_id": string,"updated_at": string,"user_company_id": string | null
                  }
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"data_json"?: Json | null,"decided_at"?: string | null,"decision_json"?: Json | null,"id"?: string,"kind": string,"ready_at"?: string | null,"reminded_24h_at"?: string | null,"reminded_72h_at"?: string | null,"resumed_at"?: string | null,"status"?: string,"token_id": string,"updated_at"?: string,"user_company_id"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"data_json"?: Json | null,"decided_at"?: string | null,"decision_json"?: Json | null,"id"?: string,"kind"?: string,"ready_at"?: string | null,"reminded_24h_at"?: string | null,"reminded_72h_at"?: string | null,"resumed_at"?: string | null,"status"?: string,"token_id"?: string,"updated_at"?: string,"user_company_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gates_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gates_user_company_id_fkey"
      columns: ["user_company_id"]
isOneToOne: false
      referencedRelation: "user_companies"
      referencedColumns: ["id"]
    }
                  ]
                },"mailboxes": {
                  Row: {
                    "connected_at": string | null,"created_at": string,"daily_send_cap": number,"email": string,"google_sub": string | null,"id": string,"last_error": string | null,"reconnect_notified_at": string | null,"revoked_at": string | null,"status": string,"updated_at": string,"user_id": string,"vault_secret_id": string | null
                  }
                  Insert: {
                    "connected_at"?: string | null,"created_at"?: string,"daily_send_cap"?: number,"email": string,"google_sub"?: string | null,"id"?: string,"last_error"?: string | null,"reconnect_notified_at"?: string | null,"revoked_at"?: string | null,"status"?: string,"updated_at"?: string,"user_id": string,"vault_secret_id"?: string | null
                  }
                  Update: {
                    "connected_at"?: string | null,"created_at"?: string,"daily_send_cap"?: number,"email"?: string,"google_sub"?: string | null,"id"?: string,"last_error"?: string | null,"reconnect_notified_at"?: string | null,"revoked_at"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string,"vault_secret_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"outreach_messages": {
                  Row: {
                    "body": string,"bounced_at": string | null,"channel": string,"claim_ids": (string)[],"contact_id": string,"created_at": string,"eligible_at": string | null,"followup_confirmed_at": string | null,"gmail_message_id": string | null,"id": string,"idempotency_key": string | null,"kind": string,"released_to_user": boolean,"reply_marked_at": string | null,"reply_type": string | null,"review_json": Json | null,"rfc_message_id": string | null,"scheduled_at": string | null,"send_attempts": number,"send_error": string | null,"send_via": string | null,"sent_at": string | null,"status": string,"subject": string | null,"thread_ref": string | null,"updated_at": string,"user_company_id": string,"with_note": boolean | null
                  }
                  Insert: {
                    "body": string,"bounced_at"?: string | null,"channel"?: string,"claim_ids"?: (string)[],"contact_id": string,"created_at"?: string,"eligible_at"?: string | null,"followup_confirmed_at"?: string | null,"gmail_message_id"?: string | null,"id"?: string,"idempotency_key"?: never,"kind": string,"released_to_user"?: boolean,"reply_marked_at"?: string | null,"reply_type"?: string | null,"review_json"?: Json | null,"rfc_message_id"?: string | null,"scheduled_at"?: string | null,"send_attempts"?: number,"send_error"?: string | null,"send_via"?: string | null,"sent_at"?: string | null,"status"?: string,"subject"?: string | null,"thread_ref"?: string | null,"updated_at"?: string,"user_company_id": string,"with_note"?: boolean | null
                  }
                  Update: {
                    "body"?: string,"bounced_at"?: string | null,"channel"?: string,"claim_ids"?: (string)[],"contact_id"?: string,"created_at"?: string,"eligible_at"?: string | null,"followup_confirmed_at"?: string | null,"gmail_message_id"?: string | null,"id"?: string,"idempotency_key"?: never,"kind"?: string,"released_to_user"?: boolean,"reply_marked_at"?: string | null,"reply_type"?: string | null,"review_json"?: Json | null,"rfc_message_id"?: string | null,"scheduled_at"?: string | null,"send_attempts"?: number,"send_error"?: string | null,"send_via"?: string | null,"sent_at"?: string | null,"status"?: string,"subject"?: string | null,"thread_ref"?: string | null,"updated_at"?: string,"user_company_id"?: string,"with_note"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "outreach_messages_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outreach_messages_user_company_id_fkey"
      columns: ["user_company_id"]
isOneToOne: false
      referencedRelation: "user_companies"
      referencedColumns: ["id"]
    }
                  ]
                },"problem_statements": {
                  Row: {
                    "company_id": string,"created_at": string,"evidence_json": NonNullable<Json>,"function": string,"id": string,"statement": string,"updated_at": string
                  }
                  Insert: {
                    "company_id": string,"created_at"?: string,"evidence_json"?: NonNullable<Json>,"function": string,"id"?: string,"statement": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"evidence_json"?: NonNullable<Json>,"function"?: string,"id"?: string,"statement"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "problem_statements_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"processed_events": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"source": string,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"source": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"source"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "compiled_filters_json": Json | null,"concierge": boolean,"created_at": string,"cv_error": string | null,"cv_json": Json | null,"cv_path": string | null,"cv_status": string,"deletion_requested_at": string | null,"email": string | null,"function": string | null,"id": string,"linkedin_plan": string | null,"preferences_json": NonNullable<Json>,"role": string,"seniority": string | null,"style_notes": string | null,"target_markets": (string)[],"timezone": string | null,"updated_at": string,"user_id": string
                  }
                  Insert: {
                    "compiled_filters_json"?: Json | null,"concierge"?: boolean,"created_at"?: string,"cv_error"?: string | null,"cv_json"?: Json | null,"cv_path"?: string | null,"cv_status"?: string,"deletion_requested_at"?: string | null,"email"?: string | null,"function"?: string | null,"id"?: string,"linkedin_plan"?: string | null,"preferences_json"?: NonNullable<Json>,"role"?: string,"seniority"?: string | null,"style_notes"?: string | null,"target_markets"?: (string)[],"timezone"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "compiled_filters_json"?: Json | null,"concierge"?: boolean,"created_at"?: string,"cv_error"?: string | null,"cv_json"?: Json | null,"cv_path"?: string | null,"cv_status"?: string,"deletion_requested_at"?: string | null,"email"?: string | null,"function"?: string | null,"id"?: string,"linkedin_plan"?: string | null,"preferences_json"?: NonNullable<Json>,"role"?: string,"seniority"?: string | null,"style_notes"?: string | null,"target_markets"?: (string)[],"timezone"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"result_cache": {
                  Row: {
                    "cost_usd": number,"created_at": string,"expires_at": string,"key": string,"result_json": NonNullable<Json>,"units": number,"user_id": string | null,"vendor": string
                  }
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"expires_at": string,"key": string,"result_json": NonNullable<Json>,"units"?: number,"user_id"?: string | null,"vendor": string
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"expires_at"?: string,"key"?: string,"result_json"?: NonNullable<Json>,"units"?: number,"user_id"?: string | null,"vendor"?: string
                  }
                  Relationships: [
                    
                  ]
                },"roles": {
                  Row: {
                    "company_id": string,"country": string | null,"created_at": string,"dedup_hash": string,"id": string,"location": string | null,"posted_at": string | null,"raw_json": Json | null,"remote": boolean | null,"source": string,"source_job_id": string | null,"title": string,"updated_at": string,"url": string
                  }
                  Insert: {
                    "company_id": string,"country"?: string | null,"created_at"?: string,"dedup_hash": string,"id"?: string,"location"?: string | null,"posted_at"?: string | null,"raw_json"?: Json | null,"remote"?: boolean | null,"source": string,"source_job_id"?: string | null,"title": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "company_id"?: string,"country"?: string | null,"created_at"?: string,"dedup_hash"?: string,"id"?: string,"location"?: string | null,"posted_at"?: string | null,"raw_json"?: Json | null,"remote"?: boolean | null,"source"?: string,"source_job_id"?: string | null,"title"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "cancel_at_period_end": boolean,"card_network": string | null,"created_at": string,"current_period_end": string | null,"id": string,"needs_manual_renewal": boolean,"price_id": string | null,"provider": string,"provider_status": string | null,"razorpay_customer_id": string | null,"razorpay_subscription_id": string | null,"status": string,"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"updated_at": string,"user_id": string
                  }
                  Insert: {
                    "cancel_at_period_end"?: boolean,"card_network"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"id"?: string,"needs_manual_renewal"?: boolean,"price_id"?: string | null,"provider"?: string,"provider_status"?: string | null,"razorpay_customer_id"?: string | null,"razorpay_subscription_id"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "cancel_at_period_end"?: boolean,"card_network"?: string | null,"created_at"?: string,"current_period_end"?: string | null,"id"?: string,"needs_manual_renewal"?: boolean,"price_id"?: string | null,"provider"?: string,"provider_status"?: string | null,"razorpay_customer_id"?: string | null,"razorpay_subscription_id"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"suppression_list": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"linkedin_url": string | null,"reason": string,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"linkedin_url"?: string | null,"reason": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"linkedin_url"?: string | null,"reason"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tailored_cvs": {
                  Row: {
                    "created_at": string,"cv_json": NonNullable<Json>,"docx_path": string | null,"fact_map_json": NonNullable<Json>,"id": string,"pdf_path": string | null,"released_to_user": boolean,"role_id": string,"status": string,"updated_at": string,"user_id": string,"version": number
                  }
                  Insert: {
                    "created_at"?: string,"cv_json": NonNullable<Json>,"docx_path"?: string | null,"fact_map_json": NonNullable<Json>,"id"?: string,"pdf_path"?: string | null,"released_to_user"?: boolean,"role_id": string,"status"?: string,"updated_at"?: string,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"cv_json"?: NonNullable<Json>,"docx_path"?: string | null,"fact_map_json"?: NonNullable<Json>,"id"?: string,"pdf_path"?: string | null,"released_to_user"?: boolean,"role_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "tailored_cvs_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"usage_ledger": {
                  Row: {
                    "campaign_id": string | null,"cost_usd": number,"created_at": string,"id": string,"is_fixture": boolean,"step": string,"units": number,"updated_at": string,"user_id": string | null,"vendor": string
                  }
                  Insert: {
                    "campaign_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"id"?: string,"is_fixture"?: boolean,"step": string,"units"?: number,"updated_at"?: string,"user_id"?: string | null,"vendor": string
                  }
                  Update: {
                    "campaign_id"?: string | null,"cost_usd"?: number,"created_at"?: string,"id"?: string,"is_fixture"?: boolean,"step"?: string,"units"?: number,"updated_at"?: string,"user_id"?: string | null,"vendor"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_ledger_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    }
                  ]
                },"user_companies": {
                  Row: {
                    "brief_token": string | null,"campaign_id": string,"company_id": string,"created_at": string,"fit_breakdown_json": Json | null,"fit_score": number | null,"id": string,"is_replacement": boolean,"rejection_reason": string | null,"role_check": string | null,"role_check_json": Json | null,"role_checked_at": string | null,"selected_problem_id": string | null,"status": string,"stop_reason": string | null,"updated_at": string,"why_you": string | null
                  }
                  Insert: {
                    "brief_token"?: string | null,"campaign_id": string,"company_id": string,"created_at"?: string,"fit_breakdown_json"?: Json | null,"fit_score"?: number | null,"id"?: string,"is_replacement"?: boolean,"rejection_reason"?: string | null,"role_check"?: string | null,"role_check_json"?: Json | null,"role_checked_at"?: string | null,"selected_problem_id"?: string | null,"status"?: string,"stop_reason"?: string | null,"updated_at"?: string,"why_you"?: string | null
                  }
                  Update: {
                    "brief_token"?: string | null,"campaign_id"?: string,"company_id"?: string,"created_at"?: string,"fit_breakdown_json"?: Json | null,"fit_score"?: number | null,"id"?: string,"is_replacement"?: boolean,"rejection_reason"?: string | null,"role_check"?: string | null,"role_check_json"?: Json | null,"role_checked_at"?: string | null,"selected_problem_id"?: string | null,"status"?: string,"stop_reason"?: string | null,"updated_at"?: string,"why_you"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_companies_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_companies_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_companies_selected_problem_id_fkey"
      columns: ["selected_problem_id"]
isOneToOne: false
      referencedRelation: "problem_statements"
      referencedColumns: ["id"]
    }
                  ]
                },"user_problem_fits": {
                  Row: {
                    "created_at": string,"id": string,"matching_win_id": string | null,"problem_statement_id": string,"selected": boolean,"updated_at": string,"user_company_id": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"matching_win_id"?: string | null,"problem_statement_id": string,"selected"?: boolean,"updated_at"?: string,"user_company_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"matching_win_id"?: string | null,"problem_statement_id"?: string,"selected"?: boolean,"updated_at"?: string,"user_company_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_problem_fits_problem_statement_id_fkey"
      columns: ["problem_statement_id"]
isOneToOne: false
      referencedRelation: "problem_statements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_problem_fits_user_company_id_fkey"
      columns: ["user_company_id"]
isOneToOne: false
      referencedRelation: "user_companies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "mailbox_token_get":
{ Args: { "p_mailbox_id": string }; Returns: string
                           },
"mailbox_token_put":
{ Args: { "p_mailbox_id": string,"p_token": string }; Returns: undefined
                           },
"bump_campaign_counter":
{ Args: { "p_by"?: number,"p_campaign": string,"p_key": string }; Returns: number
                           },
"set_campaign_counter":
{ Args: { "p_campaign": string,"p_key": string,"p_value": number }; Returns: undefined
                           },
"campaign_cost_by_vendor":
{ Args: { "p_campaign": string }; Returns: {
              "fixture_calls": number,"live_usd": number,"vendor": string
            }[]
                           },
"ledger_spend":
{ Args: { "p_campaign"?: string,"p_no_campaign"?: boolean,"p_since"?: string,"p_vendor"?: string }; Returns: number
                           },
"user_spend_since":
{ Args: { "p_since": string }; Returns: {
              "live_usd": number,"user_id": string
            }[]
                           },
"ops_campaign_spend":
{ Args: Record<PropertyKey, never>; Returns: {
              "budget_usd": number,"campaign_id": string,"spent_usd": number,"state": string,"user_id": string
            }[]
                           },
"owns_campaign":
{ Args: { "cid": string }; Returns: boolean
                           },
"owns_user_company":
{ Args: { "ucid": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
