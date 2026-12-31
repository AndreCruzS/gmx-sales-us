export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_notes: {
        Row: {
          account_id: string
          author_id: string | null
          body: string
          created_at: string
          created_via: string | null
          id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          account_id: string
          author_id?: string | null
          body: string
          created_at?: string
          created_via?: string | null
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          author_id?: string | null
          body?: string
          created_at?: string
          created_via?: string | null
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "account_notes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      account_opening_events: {
        Row: {
          action: string
          at: string
          by: string | null
          confidence: number | null
          created_at: string
          evidence_kind: string | null
          evidence_ref: string | null
          id: string
          item_id: string
          org_id: string
          origin: string | null
          reason: string | null
          updated_at: string
        }
        Insert: {
          action: string
          at?: string
          by?: string | null
          confidence?: number | null
          created_at?: string
          evidence_kind?: string | null
          evidence_ref?: string | null
          id?: string
          item_id: string
          org_id: string
          origin?: string | null
          reason?: string | null
          updated_at?: string
        }
        Update: {
          action?: string
          at?: string
          by?: string | null
          confidence?: number | null
          created_at?: string
          evidence_kind?: string | null
          evidence_ref?: string | null
          id?: string
          item_id?: string
          org_id?: string
          origin?: string | null
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_opening_events_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_opening_events_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_opening_events_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_opening_events_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_opening_events_by_fkey"
            columns: ["by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_opening_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "account_opening_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_opening_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      account_opening_items: {
        Row: {
          created_at: string
          done_at: string | null
          done_by: string | null
          due_at: string | null
          evidence_kind: string | null
          evidence_label: string | null
          evidence_ref: string | null
          id: string
          opening_id: string
          org_id: string
          origin: string | null
          step_key: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          evidence_kind?: string | null
          evidence_label?: string | null
          evidence_ref?: string | null
          id?: string
          opening_id: string
          org_id: string
          origin?: string | null
          step_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          evidence_kind?: string | null
          evidence_label?: string | null
          evidence_ref?: string | null
          id?: string
          opening_id?: string
          org_id?: string
          origin?: string | null
          step_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_opening_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_opening_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_opening_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_opening_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_opening_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_opening_items_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "account_openings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_opening_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      account_openings: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          id: string
          opened_at: string | null
          org_id: string
          owner_id: string | null
          pk_activity_id: string | null
          reopened_at: string | null
          reopened_pk_id: string | null
          started_at: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          opened_at?: string | null
          org_id: string
          owner_id?: string | null
          pk_activity_id?: string | null
          reopened_at?: string | null
          reopened_pk_id?: string | null
          started_at: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          opened_at?: string | null
          org_id?: string
          owner_id?: string | null
          pk_activity_id?: string | null
          reopened_at?: string | null
          reopened_pk_id?: string | null
          started_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "account_openings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_openings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_openings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_openings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_openings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_openings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_openings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_openings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_openings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_openings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_openings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_openings_pk_activity_id_fkey"
            columns: ["pk_activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_openings_pk_activity_id_fkey"
            columns: ["pk_activity_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_recent_activity"
            referencedColumns: ["activity_id"]
          },
        ]
      }
      account_relationships: {
        Row: {
          account_a_id: string
          account_b_id: string
          created_at: string
          created_by: string | null
          id: string
          last_confirmed_at: string | null
          notes: string | null
          org_id: string
          relationship_type: Database["public"]["Enums"]["relationship_type"]
          status: Database["public"]["Enums"]["relationship_state"]
          strength: Database["public"]["Enums"]["relationship_strength"] | null
          updated_at: string
        }
        Insert: {
          account_a_id: string
          account_b_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_confirmed_at?: string | null
          notes?: string | null
          org_id: string
          relationship_type: Database["public"]["Enums"]["relationship_type"]
          status?: Database["public"]["Enums"]["relationship_state"]
          strength?: Database["public"]["Enums"]["relationship_strength"] | null
          updated_at?: string
        }
        Update: {
          account_a_id?: string
          account_b_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_confirmed_at?: string | null
          notes?: string | null
          org_id?: string
          relationship_type?: Database["public"]["Enums"]["relationship_type"]
          status?: Database["public"]["Enums"]["relationship_state"]
          strength?: Database["public"]["Enums"]["relationship_strength"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_a_id_fkey"
            columns: ["account_a_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "account_relationships_account_b_id_fkey"
            columns: ["account_b_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_relationships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      account_rollout: {
        Row: {
          account_id: string
          created_at: string
          material_state: Database["public"]["Enums"]["rollout_gate_state"]
          merchandiser_state: Database["public"]["Enums"]["rollout_gate_state"]
          notes: string | null
          org_id: string
          pk_count: number
          pk_state: Database["public"]["Enums"]["rollout_gate_state"]
          product: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_id: string
          created_at?: string
          material_state?: Database["public"]["Enums"]["rollout_gate_state"]
          merchandiser_state?: Database["public"]["Enums"]["rollout_gate_state"]
          notes?: string | null
          org_id: string
          pk_count?: number
          pk_state?: Database["public"]["Enums"]["rollout_gate_state"]
          product?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          material_state?: Database["public"]["Enums"]["rollout_gate_state"]
          merchandiser_state?: Database["public"]["Enums"]["rollout_gate_state"]
          notes?: string | null
          org_id?: string
          pk_count?: number
          pk_state?: Database["public"]["Enums"]["rollout_gate_state"]
          product?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "account_rollout_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "account_rollout_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      accounts: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          address: string | null
          city: string | null
          created_at: string
          created_via: string | null
          display_last_verified_at: string | null
          has_display_wall: boolean
          hubspot_id: string | null
          id: string
          lead_source: string
          name: string
          org_id: string
          owner_id: string
          parent_account_id: string | null
          postal_code: string | null
          referring_account_id: string | null
          relationship_status:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          source_detail: string | null
          state: string | null
          strategic_importance:
            | Database["public"]["Enums"]["strategic_importance"]
            | null
          territory_id: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          account_type: Database["public"]["Enums"]["account_type"]
          address?: string | null
          city?: string | null
          created_at?: string
          created_via?: string | null
          display_last_verified_at?: string | null
          has_display_wall?: boolean
          hubspot_id?: string | null
          id?: string
          lead_source: string
          name: string
          org_id: string
          owner_id: string
          parent_account_id?: string | null
          postal_code?: string | null
          referring_account_id?: string | null
          relationship_status?:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          source_detail?: string | null
          state?: string | null
          strategic_importance?:
            | Database["public"]["Enums"]["strategic_importance"]
            | null
          territory_id?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          address?: string | null
          city?: string | null
          created_at?: string
          created_via?: string | null
          display_last_verified_at?: string | null
          has_display_wall?: boolean
          hubspot_id?: string | null
          id?: string
          lead_source?: string
          name?: string
          org_id?: string
          owner_id?: string
          parent_account_id?: string | null
          postal_code?: string | null
          referring_account_id?: string | null
          relationship_status?:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          source_detail?: string | null
          state?: string | null
          strategic_importance?:
            | Database["public"]["Enums"]["strategic_importance"]
            | null
          territory_id?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "accounts_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          commercial_potential: string | null
          created_at: string
          created_via: string | null
          follow_up_required: boolean
          hubspot_id: string | null
          id: string
          key_information: string | null
          location: string | null
          objective: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail: string | null
          occurred_at: string
          opportunity_id: string | null
          org_id: string
          outcomes: Database["public"]["Enums"]["activity_outcome"][]
          owner_id: string
          planned_action_id: string | null
          primary_account_id: string
          purpose: string | null
          updated_at: string
          was_planned: boolean
          what_happened: string | null
        }
        Insert: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          commercial_potential?: string | null
          created_at?: string
          created_via?: string | null
          follow_up_required?: boolean
          hubspot_id?: string | null
          id?: string
          key_information?: string | null
          location?: string | null
          objective?: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail?: string | null
          occurred_at?: string
          opportunity_id?: string | null
          org_id: string
          outcomes?: Database["public"]["Enums"]["activity_outcome"][]
          owner_id: string
          planned_action_id?: string | null
          primary_account_id: string
          purpose?: string | null
          updated_at?: string
          was_planned?: boolean
          what_happened?: string | null
        }
        Update: {
          activity_type?: Database["public"]["Enums"]["activity_type"]
          commercial_potential?: string | null
          created_at?: string
          created_via?: string | null
          follow_up_required?: boolean
          hubspot_id?: string | null
          id?: string
          key_information?: string | null
          location?: string | null
          objective?: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail?: string | null
          occurred_at?: string
          opportunity_id?: string | null
          org_id?: string
          outcomes?: Database["public"]["Enums"]["activity_outcome"][]
          owner_id?: string
          planned_action_id?: string | null
          primary_account_id?: string
          purpose?: string | null
          updated_at?: string
          was_planned?: boolean
          what_happened?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "activities_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "exception_overdue_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "next_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_upcoming"
            referencedColumns: ["next_action_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "activities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
        ]
      }
      activity_accounts: {
        Row: {
          account_id: string
          activity_id: string
          created_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["activity_account_role"]
          updated_at: string
        }
        Insert: {
          account_id: string
          activity_id: string
          created_at?: string
          id?: string
          org_id: string
          role?: Database["public"]["Enums"]["activity_account_role"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          activity_id?: string
          created_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["activity_account_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "activity_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "activity_accounts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_accounts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_recent_activity"
            referencedColumns: ["activity_id"]
          },
          {
            foreignKeyName: "activity_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_contacts: {
        Row: {
          activity_id: string
          contact_id: string
          created_at: string
          id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          activity_id: string
          contact_id: string
          created_at?: string
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          activity_id?: string
          contact_id?: string
          created_at?: string
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_contacts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_contacts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_recent_activity"
            referencedColumns: ["activity_id"]
          },
          {
            foreignKeyName: "activity_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_actions: {
        Row: {
          before: Json | null
          created_at: string
          entity: string
          entity_id: string
          id: string
          op: string
          org_id: string
          session_id: string
          tool: string
          undone_at: string | null
          updated_at: string
          user_id: string
          via: string
        }
        Insert: {
          before?: Json | null
          created_at?: string
          entity: string
          entity_id: string
          id?: string
          op: string
          org_id?: string
          session_id: string
          tool: string
          undone_at?: string | null
          updated_at?: string
          user_id?: string
          via: string
        }
        Update: {
          before?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: string
          op?: string
          org_id?: string
          session_id?: string
          tool?: string
          undone_at?: string | null
          updated_at?: string
          user_id?: string
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_candidates: {
        Row: {
          created_at: string
          created_by: string
          extracted: Json
          id: string
          matched_account_id: string | null
          matched_contact_id: string | null
          org_id: string
          raw_ref: string | null
          resolved_at: string | null
          source: Database["public"]["Enums"]["candidate_source"]
          status: Database["public"]["Enums"]["candidate_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          extracted?: Json
          id?: string
          matched_account_id?: string | null
          matched_contact_id?: string | null
          org_id: string
          raw_ref?: string | null
          resolved_at?: string | null
          source: Database["public"]["Enums"]["candidate_source"]
          status?: Database["public"]["Enums"]["candidate_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          extracted?: Json
          id?: string
          matched_account_id?: string | null
          matched_contact_id?: string | null
          org_id?: string
          raw_ref?: string | null
          resolved_at?: string | null
          source?: Database["public"]["Enums"]["candidate_source"]
          status?: Database["public"]["Enums"]["candidate_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "contact_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "contact_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contact_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_candidates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "contact_candidates_matched_contact_id_fkey"
            columns: ["matched_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_candidates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          account_id: string
          branch_id: string | null
          created_at: string
          created_via: string | null
          email: string | null
          hubspot_id: string | null
          id: string
          influence_level: Database["public"]["Enums"]["influence_level"] | null
          is_champion: boolean
          job_title: string | null
          name: string
          org_id: string
          phone: string | null
          relationship_status:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          updated_at: string
        }
        Insert: {
          account_id: string
          branch_id?: string | null
          created_at?: string
          created_via?: string | null
          email?: string | null
          hubspot_id?: string | null
          id?: string
          influence_level?:
            | Database["public"]["Enums"]["influence_level"]
            | null
          is_champion?: boolean
          job_title?: string | null
          name: string
          org_id: string
          phone?: string | null
          relationship_status?:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          branch_id?: string | null
          created_at?: string
          created_via?: string | null
          email?: string | null
          hubspot_id?: string | null
          id?: string
          influence_level?:
            | Database["public"]["Enums"]["influence_level"]
            | null
          is_champion?: boolean
          job_title?: string | null
          name?: string
          org_id?: string
          phone?: string | null
          relationship_status?:
            | Database["public"]["Enums"]["relationship_status_value"]
            | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "contacts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "distributor_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["branch_id"]
          },
          {
            foreignKeyName: "contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_aliases: {
        Row: {
          created_at: string
          created_by: string | null
          dealer_id: string
          id: string
          label: string
          label_key: string | null
          note: string | null
          org_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dealer_id: string
          id?: string
          label: string
          label_key?: string | null
          note?: string | null
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dealer_id?: string
          id?: string
          label?: string
          label_key?: string | null
          note?: string | null
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "dealer_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "dealer_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "dealer_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "dealer_aliases_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "dealer_aliases_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_orders: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          created_via: string | null
          distributor_id: string | null
          id: string
          kind: string
          lf: number | null
          note: string | null
          ordered_on: string
          org_id: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          distributor_id?: string | null
          id?: string
          kind: string
          lf?: number | null
          note?: string | null
          ordered_on: string
          org_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          distributor_id?: string | null
          id?: string
          kind?: string
          lf?: number | null
          note?: string | null
          ordered_on?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_orders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_orders_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_comment_reads: {
        Row: {
          account_id: string
          created_at: string
          id: string
          membership_id: string
          org_id: string
          seen_at: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          membership_id: string
          org_id: string
          seen_at: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          membership_id?: string
          org_id?: string
          seen_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      dealer_step_marks: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          org_id: string
          photo_path: string | null
          put_up: boolean
          step_key: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          org_id: string
          photo_path?: string | null
          put_up?: boolean
          step_key: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          org_id?: string
          photo_path?: string | null
          put_up?: boolean
          step_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_step_marks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_step_marks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_step_marks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dealer_stock_checks: {
        Row: {
          account_id: string
          checked_on: string
          created_at: string
          created_by: string | null
          created_via: string | null
          id: string
          note: string | null
          org_id: string
          outcome: string
          reorder_on: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          checked_on: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          id?: string
          note?: string | null
          org_id: string
          outcome: string
          reorder_on?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          checked_on?: string
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          id?: string
          note?: string | null
          org_id?: string
          outcome?: string
          reorder_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealer_stock_checks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_stock_checks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealer_stock_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      distributor_branches: {
        Row: {
          city: string | null
          created_at: string
          distributor_id: string
          external_code: string | null
          id: string
          name: string
          org_id: string
          state: string | null
          territory_id: string | null
          updated_at: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          distributor_id: string
          external_code?: string | null
          id?: string
          name: string
          org_id: string
          state?: string | null
          territory_id?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          distributor_id?: string
          external_code?: string | null
          id?: string
          name?: string
          org_id?: string
          state?: string | null
          territory_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "distributor_branches_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "distributor_branches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distributor_branches_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "distributor_branches_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "distributor_branches_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "distributor_branches_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      distributor_house_accounts: {
        Row: {
          created_at: string
          dealer_label: string
          distributor_id: string
          id: string
          kind: string
          note: string | null
          org_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          dealer_label: string
          distributor_id: string
          id?: string
          kind: string
          note?: string | null
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dealer_label?: string
          distributor_id?: string
          id?: string
          kind?: string
          note?: string | null
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "distributor_house_accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_attachments: {
        Row: {
          classification:
            | Database["public"]["Enums"]["attachment_classification"]
            | null
          created_at: string
          filename: string | null
          id: string
          linked_opportunity_id: string | null
          linked_project_id: string | null
          message_id: string
          mime_type: string | null
          org_id: string
          sha256: string
          size_bytes: number | null
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          classification?:
            | Database["public"]["Enums"]["attachment_classification"]
            | null
          created_at?: string
          filename?: string | null
          id?: string
          linked_opportunity_id?: string | null
          linked_project_id?: string | null
          message_id: string
          mime_type?: string | null
          org_id: string
          sha256: string
          size_bytes?: number | null
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          classification?:
            | Database["public"]["Enums"]["attachment_classification"]
            | null
          created_at?: string
          filename?: string | null
          id?: string
          linked_opportunity_id?: string | null
          linked_project_id?: string | null
          message_id?: string
          mime_type?: string | null
          org_id?: string
          sha256?: string
          size_bytes?: number | null
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_attachments_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_attachments_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_attachments_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_attachments_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_attachments_linked_project_id_fkey"
            columns: ["linked_project_id"]
            isOneToOne: false
            referencedRelation: "exception_project_no_dealer"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_attachments_linked_project_id_fkey"
            columns: ["linked_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "email_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_attachments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_messages: {
        Row: {
          body_ref: string | null
          cc_addrs: string[]
          created_at: string
          direction: Database["public"]["Enums"]["email_direction"] | null
          from_addr: string | null
          gmail_message_id: string
          has_attachments: boolean
          id: string
          org_id: string
          sent_at: string | null
          snippet: string | null
          thread_id: string
          to_addrs: string[]
          updated_at: string
        }
        Insert: {
          body_ref?: string | null
          cc_addrs?: string[]
          created_at?: string
          direction?: Database["public"]["Enums"]["email_direction"] | null
          from_addr?: string | null
          gmail_message_id: string
          has_attachments?: boolean
          id?: string
          org_id: string
          sent_at?: string | null
          snippet?: string | null
          thread_id: string
          to_addrs?: string[]
          updated_at?: string
        }
        Update: {
          body_ref?: string | null
          cc_addrs?: string[]
          created_at?: string
          direction?: Database["public"]["Enums"]["email_direction"] | null
          from_addr?: string | null
          gmail_message_id?: string
          has_attachments?: boolean
          id?: string
          org_id?: string
          sent_at?: string | null
          snippet?: string | null
          thread_id?: string
          to_addrs?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "email_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      email_sync_state: {
        Row: {
          created_at: string
          history_id: string | null
          id: string
          last_synced_at: string | null
          membership_id: string
          org_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          history_id?: string | null
          id?: string
          last_synced_at?: string | null
          membership_id: string
          org_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          history_id?: string | null
          id?: string
          last_synced_at?: string | null
          membership_id?: string
          org_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_sync_state_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "email_sync_state_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "email_sync_state_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_sync_state_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_sync_state_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "email_sync_state_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_threads: {
        Row: {
          created_at: string
          first_message_at: string | null
          gmail_thread_id: string
          id: string
          last_direction: Database["public"]["Enums"]["email_direction"] | null
          last_extracted_at: string | null
          last_message_at: string | null
          linked_opportunity_id: string | null
          linked_project_id: string | null
          matched_account_id: string | null
          matched_contact_id: string | null
          membership_id: string
          open_commitments: Json
          org_id: string
          participants: Json
          status: string
          subject: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          first_message_at?: string | null
          gmail_thread_id: string
          id?: string
          last_direction?: Database["public"]["Enums"]["email_direction"] | null
          last_extracted_at?: string | null
          last_message_at?: string | null
          linked_opportunity_id?: string | null
          linked_project_id?: string | null
          matched_account_id?: string | null
          matched_contact_id?: string | null
          membership_id: string
          open_commitments?: Json
          org_id: string
          participants?: Json
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_message_at?: string | null
          gmail_thread_id?: string
          id?: string
          last_direction?: Database["public"]["Enums"]["email_direction"] | null
          last_extracted_at?: string | null
          last_message_at?: string | null
          linked_opportunity_id?: string | null
          linked_project_id?: string | null
          matched_account_id?: string | null
          matched_contact_id?: string | null
          membership_id?: string
          open_commitments?: Json
          org_id?: string
          participants?: Json
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_threads_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_linked_opportunity_id_fkey"
            columns: ["linked_opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_linked_project_id_fkey"
            columns: ["linked_project_id"]
            isOneToOne: false
            referencedRelation: "exception_project_no_dealer"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_linked_project_id_fkey"
            columns: ["linked_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "email_threads_matched_account_id_fkey"
            columns: ["matched_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "email_threads_matched_contact_id_fkey"
            columns: ["matched_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "email_threads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "email_threads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "email_threads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_threads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "email_threads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exception_snapshots: {
        Row: {
          cleared_at: string | null
          created_at: string
          detail: string | null
          detected_at: string
          exception_type: string
          id: string
          org_id: string
          owner_membership_id: string | null
          subject_id: string
          subject_type: string
          title: string | null
          updated_at: string
        }
        Insert: {
          cleared_at?: string | null
          created_at?: string
          detail?: string | null
          detected_at?: string
          exception_type: string
          id?: string
          org_id: string
          owner_membership_id?: string | null
          subject_id: string
          subject_type: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          cleared_at?: string | null
          created_at?: string
          detail?: string | null
          detected_at?: string
          exception_type?: string
          id?: string
          org_id?: string
          owner_membership_id?: string | null
          subject_id?: string
          subject_type?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exception_snapshots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exception_snapshots_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "exception_snapshots_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "exception_snapshots_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "exception_snapshots_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exception_snapshots_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      google_connections: {
        Row: {
          connected_at: string
          google_email: string | null
          membership_id: string
          org_id: string
          refresh_token: string | null
          scopes: string[]
          updated_at: string
        }
        Insert: {
          connected_at?: string
          google_email?: string | null
          membership_id: string
          org_id: string
          refresh_token?: string | null
          scopes?: string[]
          updated_at?: string
        }
        Update: {
          connected_at?: string
          google_email?: string | null
          membership_id?: string
          org_id?: string
          refresh_token?: string | null
          scopes?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_connections_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "google_connections_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "google_connections_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "google_connections_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_connections_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      hubspot_sync_cursors: {
        Row: {
          created_at: string
          cursor: string
          org_id: string
          stream: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          cursor: string
          org_id: string
          stream: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cursor?: string
          org_id?: string
          stream?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hubspot_sync_cursors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hubspot_sync_errors: {
        Row: {
          created_at: string
          direction: string
          entity_id: string | null
          entity_type: string
          error: string
          hubspot_id: string | null
          id: string
          org_id: string
          payload: Json
          resolved_at: string | null
          retry_count: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          direction: string
          entity_id?: string | null
          entity_type: string
          error: string
          hubspot_id?: string | null
          id?: string
          org_id: string
          payload: Json
          resolved_at?: string | null
          retry_count?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          direction?: string
          entity_id?: string | null
          entity_type?: string
          error?: string
          hubspot_id?: string | null
          id?: string
          org_id?: string
          payload?: Json
          resolved_at?: string | null
          retry_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hubspot_sync_errors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hubspot_sync_snapshots: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          hubspot_id: string
          org_id: string
          synced_at: string
          synced_props: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          hubspot_id: string
          org_id: string
          synced_at?: string
          synced_props: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          hubspot_id?: string
          org_id?: string
          synced_at?: string
          synced_props?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hubspot_sync_snapshots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          debrief_language: string
          id: string
          joined_at: string
          manager_id: string | null
          org_id: string
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["membership_status"]
          territory_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          debrief_language?: string
          id?: string
          joined_at?: string
          manager_id?: string | null
          org_id: string
          role?: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          territory_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          debrief_language?: string
          id?: string
          joined_at?: string
          manager_id?: string | null
          org_id?: string
          role?: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          territory_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      next_action_note_versions: {
        Row: {
          body: string
          id: string
          note_id: string
          org_id: string
          replaced_at: string
          updated_at: string
        }
        Insert: {
          body: string
          id?: string
          note_id: string
          org_id: string
          replaced_at?: string
          updated_at?: string
        }
        Update: {
          body?: string
          id?: string
          note_id?: string
          org_id?: string
          replaced_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "next_action_note_versions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "next_action_notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_note_versions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      next_action_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          created_via: string | null
          edited_at: string | null
          id: string
          next_action_id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          created_via?: string | null
          edited_at?: string | null
          id?: string
          next_action_id: string
          org_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          created_via?: string | null
          edited_at?: string | null
          id?: string
          next_action_id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "next_action_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_action_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_action_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_action_notes_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "exception_overdue_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_notes_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "next_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_notes_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_upcoming"
            referencedColumns: ["next_action_id"]
          },
          {
            foreignKeyName: "next_action_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      next_action_reads: {
        Row: {
          last_read_at: string
          membership_id: string
          next_action_id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          last_read_at?: string
          membership_id: string
          next_action_id: string
          org_id: string
          updated_at?: string
        }
        Update: {
          last_read_at?: string
          membership_id?: string
          next_action_id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "next_action_reads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_action_reads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_action_reads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_reads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_reads_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_action_reads_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "exception_overdue_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_reads_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "next_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_reads_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_upcoming"
            referencedColumns: ["next_action_id"]
          },
          {
            foreignKeyName: "next_action_reads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      next_action_subtasks: {
        Row: {
          created_at: string
          created_by: string | null
          created_via: string | null
          done_at: string | null
          id: string
          next_action_id: string
          org_id: string
          position: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          done_at?: string | null
          id?: string
          next_action_id: string
          org_id: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          done_at?: string | null
          id?: string
          next_action_id?: string
          org_id?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "next_action_subtasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_subtasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "exception_overdue_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "next_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_action_subtasks_next_action_id_fkey"
            columns: ["next_action_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_upcoming"
            referencedColumns: ["next_action_id"]
          },
          {
            foreignKeyName: "next_action_subtasks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      next_actions: {
        Row: {
          account_id: string | null
          action: string
          activity_id: string | null
          calendar_event_id: string | null
          calendar_origin: string | null
          completed_at: string | null
          counterparty_account_id: string | null
          created_at: string
          created_via: string | null
          due_date: string
          due_time: string | null
          duration_minutes: number | null
          entered_by: string | null
          hubspot_id: string | null
          id: string
          important: boolean | null
          item_type: Database["public"]["Enums"]["next_action_type"] | null
          kind: Database["public"]["Enums"]["next_action_kind"] | null
          last_changed_at: string | null
          last_changed_by: string | null
          objective: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail: string | null
          opening_item_id: string | null
          opportunity_id: string | null
          org_id: string
          owner_id: string
          priority: Database["public"]["Enums"]["next_action_priority"] | null
          priority_days: number | null
          progress: Database["public"]["Enums"]["next_action_progress"]
          project_id: string | null
          source: Database["public"]["Enums"]["next_action_source"]
          source_ref: string | null
          time_zone: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          action: string
          activity_id?: string | null
          calendar_event_id?: string | null
          calendar_origin?: string | null
          completed_at?: string | null
          counterparty_account_id?: string | null
          created_at?: string
          created_via?: string | null
          due_date: string
          due_time?: string | null
          duration_minutes?: number | null
          entered_by?: string | null
          hubspot_id?: string | null
          id?: string
          important?: boolean | null
          item_type?: Database["public"]["Enums"]["next_action_type"] | null
          kind?: Database["public"]["Enums"]["next_action_kind"] | null
          last_changed_at?: string | null
          last_changed_by?: string | null
          objective?: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail?: string | null
          opening_item_id?: string | null
          opportunity_id?: string | null
          org_id: string
          owner_id: string
          priority?: Database["public"]["Enums"]["next_action_priority"] | null
          priority_days?: number | null
          progress?: Database["public"]["Enums"]["next_action_progress"]
          project_id?: string | null
          source?: Database["public"]["Enums"]["next_action_source"]
          source_ref?: string | null
          time_zone?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          action?: string
          activity_id?: string | null
          calendar_event_id?: string | null
          calendar_origin?: string | null
          completed_at?: string | null
          counterparty_account_id?: string | null
          created_at?: string
          created_via?: string | null
          due_date?: string
          due_time?: string | null
          duration_minutes?: number | null
          entered_by?: string | null
          hubspot_id?: string | null
          id?: string
          important?: boolean | null
          item_type?: Database["public"]["Enums"]["next_action_type"] | null
          kind?: Database["public"]["Enums"]["next_action_kind"] | null
          last_changed_at?: string | null
          last_changed_by?: string | null
          objective?: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail?: string | null
          opening_item_id?: string | null
          opportunity_id?: string | null
          org_id?: string
          owner_id?: string
          priority?: Database["public"]["Enums"]["next_action_priority"] | null
          priority_days?: number | null
          progress?: Database["public"]["Enums"]["next_action_progress"]
          project_id?: string | null
          source?: Database["public"]["Enums"]["next_action_source"]
          source_ref?: string | null
          time_zone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_recent_activity"
            referencedColumns: ["activity_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "next_actions_counterparty_account_id_fkey"
            columns: ["counterparty_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_actions_last_changed_by_fkey"
            columns: ["last_changed_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_last_changed_by_fkey"
            columns: ["last_changed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_last_changed_by_fkey"
            columns: ["last_changed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_last_changed_by_fkey"
            columns: ["last_changed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_last_changed_by_fkey"
            columns: ["last_changed_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_actions_opening_item_id_fkey"
            columns: ["opening_item_id"]
            isOneToOne: false
            referencedRelation: "account_opening_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "next_actions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "exception_project_no_dealer"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      opening_step_definitions: {
        Row: {
          active: boolean
          card: string
          created_at: string
          due_hours: number | null
          id: string
          key: string
          label: string
          org_id: string
          position: number
          reader_hint: string | null
          rule: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          card: string
          created_at?: string
          due_hours?: number | null
          id?: string
          key: string
          label: string
          org_id: string
          position: number
          reader_hint?: string | null
          rule: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          card?: string
          created_at?: string
          due_hours?: number | null
          id?: string
          key?: string
          label?: string
          org_id?: string
          position?: number
          reader_hint?: string | null
          rule?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opening_step_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          alternative_product: string | null
          application: string | null
          architect_id: string | null
          builder_id: string | null
          competitor: string | null
          contact_id: string | null
          contractor_id: string | null
          created_at: string
          current_blocker: string | null
          current_status: string | null
          dealer_id: string | null
          developer_id: string | null
          distributor_id: string | null
          estimated_quantity: number | null
          estimated_revenue: number | null
          expected_close_date: string | null
          hubspot_id: string | null
          id: string
          lead_source: string | null
          name: string
          org_id: string
          owner_id: string
          primary_account_id: string
          probability: number | null
          product: string | null
          project_id: string | null
          quantity_unit: string | null
          referring_account_id: string | null
          risk: string | null
          source_detail: string | null
          stage: Database["public"]["Enums"]["opportunity_stage"]
          territory_id: string
          updated_at: string
        }
        Insert: {
          alternative_product?: string | null
          application?: string | null
          architect_id?: string | null
          builder_id?: string | null
          competitor?: string | null
          contact_id?: string | null
          contractor_id?: string | null
          created_at?: string
          current_blocker?: string | null
          current_status?: string | null
          dealer_id?: string | null
          developer_id?: string | null
          distributor_id?: string | null
          estimated_quantity?: number | null
          estimated_revenue?: number | null
          expected_close_date?: string | null
          hubspot_id?: string | null
          id?: string
          lead_source?: string | null
          name: string
          org_id: string
          owner_id: string
          primary_account_id: string
          probability?: number | null
          product?: string | null
          project_id?: string | null
          quantity_unit?: string | null
          referring_account_id?: string | null
          risk?: string | null
          source_detail?: string | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          territory_id: string
          updated_at?: string
        }
        Update: {
          alternative_product?: string | null
          application?: string | null
          architect_id?: string | null
          builder_id?: string | null
          competitor?: string | null
          contact_id?: string | null
          contractor_id?: string | null
          created_at?: string
          current_blocker?: string | null
          current_status?: string | null
          dealer_id?: string | null
          developer_id?: string | null
          distributor_id?: string | null
          estimated_quantity?: number | null
          estimated_revenue?: number | null
          expected_close_date?: string | null
          hubspot_id?: string | null
          id?: string
          lead_source?: string | null
          name?: string
          org_id?: string
          owner_id?: string
          primary_account_id?: string
          probability?: number | null
          product?: string | null
          project_id?: string | null
          quantity_unit?: string | null
          referring_account_id?: string | null
          risk?: string | null
          source_detail?: string | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          territory_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_architect_id_fkey"
            columns: ["architect_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_primary_account_id_fkey"
            columns: ["primary_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "exception_project_no_dealer"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "opportunities_referring_account_id_fkey"
            columns: ["referring_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_stage_events: {
        Row: {
          changed_by: string | null
          created_at: string
          from_stage: Database["public"]["Enums"]["opportunity_stage"] | null
          id: string
          occurred_at: string
          opportunity_id: string
          org_id: string
          to_stage: Database["public"]["Enums"]["opportunity_stage"]
          updated_at: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["opportunity_stage"] | null
          id?: string
          occurred_at?: string
          opportunity_id: string
          org_id: string
          to_stage: Database["public"]["Enums"]["opportunity_stage"]
          updated_at?: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["opportunity_stage"] | null
          id?: string
          occurred_at?: string
          opportunity_id?: string
          org_id?: string
          to_stage?: Database["public"]["Enums"]["opportunity_stage"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_stage_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_customer_links: {
        Row: {
          account_id: string
          created_at: string
          customer_id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          customer_id: string
          org_id?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          customer_id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "order_customer_links_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "order_customer_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_customers_mirror: {
        Row: {
          account_number: string | null
          id: string
          name: string
          org_id: string
          synced_at: string
          updated_at: string | null
        }
        Insert: {
          account_number?: string | null
          id: string
          name: string
          org_id?: string
          synced_at?: string
          updated_at?: string | null
        }
        Update: {
          account_number?: string | null
          id?: string
          name?: string
          org_id?: string
          synced_at?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_customers_mirror_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      orders_mirror: {
        Row: {
          archived_at: string | null
          buyer_name: string | null
          created_at: string | null
          customer_branch: string | null
          customer_id: string | null
          customer_name: string
          delivered_at: string | null
          estimated_delivery: string | null
          id: string
          items: Json | null
          order_date_po: string | null
          order_number: string
          order_type: string | null
          org_id: string
          po_number: string | null
          priority: string | null
          ship_to_city: string | null
          ship_to_state: string | null
          status: string
          synced_at: string
          total_value: number | null
          updated_at: string | null
        }
        Insert: {
          archived_at?: string | null
          buyer_name?: string | null
          created_at?: string | null
          customer_branch?: string | null
          customer_id?: string | null
          customer_name: string
          delivered_at?: string | null
          estimated_delivery?: string | null
          id: string
          items?: Json | null
          order_date_po?: string | null
          order_number: string
          order_type?: string | null
          org_id?: string
          po_number?: string | null
          priority?: string | null
          ship_to_city?: string | null
          ship_to_state?: string | null
          status: string
          synced_at?: string
          total_value?: number | null
          updated_at?: string | null
        }
        Update: {
          archived_at?: string | null
          buyer_name?: string | null
          created_at?: string | null
          customer_branch?: string | null
          customer_id?: string | null
          customer_name?: string
          delivered_at?: string | null
          estimated_delivery?: string | null
          id?: string
          items?: Json | null
          order_date_po?: string | null
          order_number?: string
          order_type?: string | null
          org_id?: string
          po_number?: string | null
          priority?: string | null
          ship_to_city?: string | null
          ship_to_state?: string | null
          status?: string
          synced_at?: string
          total_value?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_mirror_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_email_exclusions: {
        Row: {
          created_at: string
          id: string
          org_id: string
          pattern: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          pattern: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          pattern?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_email_exclusions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_integrations: {
        Row: {
          config: Json
          created_at: string
          credential_ref: string
          id: string
          last_verified_at: string | null
          org_id: string
          provider: Database["public"]["Enums"]["integration_provider"]
          status: string
          updated_at: string
        }
        Insert: {
          config?: Json
          created_at?: string
          credential_ref: string
          id?: string
          last_verified_at?: string | null
          org_id: string
          provider: Database["public"]["Enums"]["integration_provider"]
          status?: string
          updated_at?: string
        }
        Update: {
          config?: Json
          created_at?: string
          credential_ref?: string
          id?: string
          last_verified_at?: string | null
          org_id?: string
          provider?: Database["public"]["Enums"]["integration_provider"]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_integrations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          settings: Json
          slug: string
          status: Database["public"]["Enums"]["org_status"]
          updated_at: string
          workspace_domain: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          settings?: Json
          slug: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
          workspace_domain?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          settings?: Json
          slug?: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
          workspace_domain?: string | null
        }
        Relationships: []
      }
      project_stakeholders: {
        Row: {
          account_id: string
          created_at: string
          id: string
          org_id: string
          project_id: string
          stakeholder_role: Database["public"]["Enums"]["project_stakeholder_role"]
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          org_id: string
          project_id: string
          stakeholder_role: Database["public"]["Enums"]["project_stakeholder_role"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          org_id?: string
          project_id?: string
          stakeholder_role?: Database["public"]["Enums"]["project_stakeholder_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "project_stakeholders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "project_stakeholders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_stakeholders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "exception_project_no_dealer"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "project_stakeholders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string | null
          estimated_completion_date: string | null
          estimated_construction_date: string | null
          estimated_size: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          org_id: string
          project_type: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          estimated_completion_date?: string | null
          estimated_construction_date?: string | null
          estimated_size?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          org_id: string
          project_type?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimated_completion_date?: string | null
          estimated_construction_date?: string | null
          estimated_size?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          project_type?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_items: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          input_uom: string
          lf: number
          lf_per_piece: number | null
          nominal_size: string | null
          opportunity_id: string
          org_id: string
          price_per_lf: number | null
          profile: string | null
          qty_input: number
          sku: string
          species: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          input_uom: string
          lf: number
          lf_per_piece?: number | null
          nominal_size?: string | null
          opportunity_id: string
          org_id: string
          price_per_lf?: number | null
          profile?: string | null
          qty_input: number
          sku: string
          species?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          input_uom?: string
          lf?: number
          lf_per_piece?: number | null
          nominal_size?: string | null
          opportunity_id?: string
          org_id?: string
          price_per_lf?: number | null
          profile?: string | null
          qty_input?: number
          sku?: string
          species?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "quote_items_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "quote_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "quote_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "quote_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "quote_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_no_next_action"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_opportunity_stale"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "exception_quote_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "quote_items_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rep_mirror_calendars: {
        Row: {
          created_at: string
          google_calendar_id: string
          last_error: string | null
          last_synced_at: string | null
          lives_in: string
          membership_id: string
          org_id: string
          shared_with: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          google_calendar_id: string
          last_error?: string | null
          last_synced_at?: string | null
          lives_in?: string
          membership_id: string
          org_id: string
          shared_with?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          google_calendar_id?: string
          last_error?: string | null
          last_synced_at?: string | null
          lives_in?: string
          membership_id?: string
          org_id?: string
          shared_with?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rep_mirror_calendars_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "rep_mirror_calendars_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "rep_mirror_calendars_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "rep_mirror_calendars_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rep_mirror_calendars_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "rep_mirror_calendars_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sell_through: {
        Row: {
          branch_id: string
          created_at: string
          dealer_id: string | null
          dealer_label: string | null
          id: string
          ly_quantity: number | null
          org_id: string
          period: string
          product: string | null
          product_line: string | null
          quantity: number
          source_quantity: number | null
          source_unit: string | null
          unit: string
          updated_at: string
          upload_id: string
          value: number | null
        }
        Insert: {
          branch_id: string
          created_at?: string
          dealer_id?: string | null
          dealer_label?: string | null
          id?: string
          ly_quantity?: number | null
          org_id: string
          period: string
          product?: string | null
          product_line?: string | null
          quantity?: number
          source_quantity?: number | null
          source_unit?: string | null
          unit?: string
          updated_at?: string
          upload_id: string
          value?: number | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          dealer_id?: string | null
          dealer_label?: string | null
          id?: string
          ly_quantity?: number | null
          org_id?: string
          period?: string
          product?: string | null
          product_line?: string | null
          quantity?: number
          source_quantity?: number | null
          source_unit?: string | null
          unit?: string
          updated_at?: string
          upload_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "distributor_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["branch_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "sell_through_dealer_id_fkey"
            columns: ["dealer_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "sell_through_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "sell_through_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      sell_through_uploads: {
        Row: {
          branch_id: string | null
          detail: string
          distributor_id: string
          filename: string | null
          id: string
          notes: string | null
          org_id: string
          period: string
          period_kind: Database["public"]["Enums"]["sell_period_kind"]
          row_count: number
          storage_path: string | null
          unmatched_count: number
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          branch_id?: string | null
          detail?: string
          distributor_id: string
          filename?: string | null
          id?: string
          notes?: string | null
          org_id: string
          period: string
          period_kind?: Database["public"]["Enums"]["sell_period_kind"]
          row_count?: number
          storage_path?: string | null
          unmatched_count?: number
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          branch_id?: string | null
          detail?: string
          distributor_id?: string
          filename?: string | null
          id?: string
          notes?: string | null
          org_id?: string
          period?: string
          period_kind?: Database["public"]["Enums"]["sell_period_kind"]
          row_count?: number
          storage_path?: string | null
          unmatched_count?: number
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_uploads_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "distributor_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_uploads_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["branch_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_distributor_id_fkey"
            columns: ["distributor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "sell_through_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sell_through_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      support_assignments: {
        Row: {
          created_at: string
          id: string
          org_id: string
          rep_membership_id: string
          support_membership_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          rep_membership_id: string
          support_membership_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          rep_membership_id?: string
          support_membership_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_assignments_rep_membership_id_fkey"
            columns: ["rep_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "support_assignments_rep_membership_id_fkey"
            columns: ["rep_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "support_assignments_rep_membership_id_fkey"
            columns: ["rep_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "support_assignments_rep_membership_id_fkey"
            columns: ["rep_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_assignments_rep_membership_id_fkey"
            columns: ["rep_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "support_assignments_support_membership_id_fkey"
            columns: ["support_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "support_assignments_support_membership_id_fkey"
            columns: ["support_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "support_assignments_support_membership_id_fkey"
            columns: ["support_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "support_assignments_support_membership_id_fkey"
            columns: ["support_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_assignments_support_membership_id_fkey"
            columns: ["support_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      team_calendars: {
        Row: {
          created_at: string
          google_calendar_id: string | null
          last_error: string | null
          last_synced_at: string | null
          org_id: string
          owner_membership_id: string
          summary: string
          sync_lease_until: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          google_calendar_id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          org_id: string
          owner_membership_id: string
          summary?: string
          sync_lease_until?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          google_calendar_id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          org_id?: string
          owner_membership_id?: string
          summary?: string
          sync_lease_until?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_calendars_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_calendars_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "team_calendars_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "team_calendars_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "team_calendars_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_calendars_owner_membership_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      territories: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string
          region: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id: string
          region?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          region?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "territories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      territory_cities: {
        Row: {
          city: string
          county: string | null
          created_at: string
          org_id: string
          state: string
          territory_id: string
          updated_at: string
        }
        Insert: {
          city: string
          county?: string | null
          created_at?: string
          org_id: string
          state: string
          territory_id: string
          updated_at?: string
        }
        Update: {
          city?: string
          county?: string | null
          created_at?: string
          org_id?: string
          state?: string
          territory_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "territory_cities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "territory_cities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "territory_cities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_cities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_cities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      territory_states: {
        Row: {
          created_at: string
          org_id: string
          state: string
          territory_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          org_id: string
          state: string
          territory_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          org_id?: string
          state?: string
          territory_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "territory_states_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "territory_states_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "territory_states_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_states_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_states_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      territory_targets: {
        Row: {
          created_at: string
          monthly_lf: number
          org_id: string
          territory_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          monthly_lf: number
          org_id: string
          territory_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          monthly_lf?: number
          org_id?: string
          territory_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "territory_targets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "territory_targets_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "territory_targets_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_targets_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "territory_targets_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_hierarchy: {
        Row: {
          ancestor_id: string
          created_at: string
          depth: number
          descendant_id: string
          id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          ancestor_id: string
          created_at?: string
          depth: number
          descendant_id: string
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          ancestor_id?: string
          created_at?: string
          depth?: number
          descendant_id?: string
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_hierarchy_ancestor_id_fkey"
            columns: ["ancestor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "user_hierarchy_ancestor_id_fkey"
            columns: ["ancestor_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "user_hierarchy_ancestor_id_fkey"
            columns: ["ancestor_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "user_hierarchy_ancestor_id_fkey"
            columns: ["ancestor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_hierarchy_ancestor_id_fkey"
            columns: ["ancestor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "user_hierarchy_descendant_id_fkey"
            columns: ["descendant_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "user_hierarchy_descendant_id_fkey"
            columns: ["descendant_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "user_hierarchy_descendant_id_fkey"
            columns: ["descendant_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "user_hierarchy_descendant_id_fkey"
            columns: ["descendant_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_hierarchy_descendant_id_fkey"
            columns: ["descendant_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "user_hierarchy_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          last_active_org_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          last_active_org_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          last_active_org_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_last_active_org_id_fkey"
            columns: ["last_active_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_captures: {
        Row: {
          account_id: string | null
          activity_id: string | null
          ai_draft: Json | null
          audio_path: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          language: string | null
          org_id: string
          owner_id: string
          planned_action_id: string | null
          reviewed_at: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["voice_capture_status"]
          transcript: string | null
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          activity_id?: string | null
          ai_draft?: Json | null
          audio_path?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language?: string | null
          org_id: string
          owner_id: string
          planned_action_id?: string | null
          reviewed_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["voice_capture_status"]
          transcript?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          activity_id?: string | null
          ai_draft?: Json | null
          audio_path?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language?: string | null
          org_id?: string
          owner_id?: string
          planned_action_id?: string | null
          reviewed_at?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["voice_capture_status"]
          transcript?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "voice_captures_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "voice_captures_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_captures_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_recent_activity"
            referencedColumns: ["activity_id"]
          },
          {
            foreignKeyName: "voice_captures_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_captures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "voice_captures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "voice_captures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_captures_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "voice_captures_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "exception_overdue_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "voice_captures_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "next_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_captures_planned_action_id_fkey"
            columns: ["planned_action_id"]
            isOneToOne: false
            referencedRelation: "weekly_review_upcoming"
            referencedColumns: ["next_action_id"]
          },
        ]
      }
      wall_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          org_id: string
          updated_at: string
          wall_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          org_id: string
          updated_at?: string
          wall_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          org_id?: string
          updated_at?: string
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_comments_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_deliveries: {
        Row: {
          bol_number: string | null
          carrier: string | null
          city: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          delivery_on: string | null
          distributor_branch_id: string | null
          instructions: string | null
          org_id: string
          receiving_hours: string | null
          recipient: string | null
          shipped_on: string | null
          state: string | null
          street: string | null
          tracking_number: string | null
          updated_at: string
          updated_by: string | null
          wall_id: string
          zip: string | null
        }
        Insert: {
          bol_number?: string | null
          carrier?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          delivery_on?: string | null
          distributor_branch_id?: string | null
          instructions?: string | null
          org_id: string
          receiving_hours?: string | null
          recipient?: string | null
          shipped_on?: string | null
          state?: string | null
          street?: string | null
          tracking_number?: string | null
          updated_at?: string
          updated_by?: string | null
          wall_id: string
          zip?: string | null
        }
        Update: {
          bol_number?: string | null
          carrier?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          delivery_on?: string | null
          distributor_branch_id?: string | null
          instructions?: string | null
          org_id?: string
          receiving_hours?: string | null
          recipient?: string | null
          shipped_on?: string | null
          state?: string | null
          street?: string | null
          tracking_number?: string | null
          updated_at?: string
          updated_by?: string | null
          wall_id?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wall_deliveries_distributor_branch_id_fkey"
            columns: ["distributor_branch_id"]
            isOneToOne: false
            referencedRelation: "distributor_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_deliveries_distributor_branch_id_fkey"
            columns: ["distributor_branch_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["branch_id"]
          },
          {
            foreignKeyName: "wall_deliveries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_deliveries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_deliveries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_deliveries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_deliveries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_deliveries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_deliveries_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: true
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_documents: {
        Row: {
          created_at: string
          folder_id: string | null
          id: string
          last_version: number
          org_id: string
          updated_at: string
          wall_id: string
        }
        Insert: {
          created_at?: string
          id: string
          last_version?: number
          org_id: string
          updated_at?: string
          wall_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_version?: number
          org_id?: string
          updated_at?: string
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_documents_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          org_id: string
          params: Json
          seq: number
          step_no: number | null
          updated_at: string
          wall_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          org_id: string
          params?: Json
          seq?: never
          step_no?: number | null
          updated_at?: string
          wall_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          params?: Json
          seq?: never
          step_no?: number | null
          updated_at?: string
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_events_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_files: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_name: string | null
          created_at: string
          created_by: string | null
          doc_id: string
          file_name: string
          height_px: number | null
          id: string
          kind: string
          mime_type: string
          org_id: string
          signage_item_id: string | null
          size_bytes: number
          storage_path: string
          surface_id: string | null
          thumb_path: string | null
          updated_at: string
          version_no: number
          view_path: string | null
          wall_id: string
          width_px: number | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_name?: string | null
          created_at?: string
          created_by?: string | null
          doc_id: string
          file_name: string
          height_px?: number | null
          id?: string
          kind: string
          mime_type: string
          org_id: string
          signage_item_id?: string | null
          size_bytes: number
          storage_path: string
          surface_id?: string | null
          thumb_path?: string | null
          updated_at?: string
          version_no?: number
          view_path?: string | null
          wall_id: string
          width_px?: number | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_name?: string | null
          created_at?: string
          created_by?: string | null
          doc_id?: string
          file_name?: string
          height_px?: number | null
          id?: string
          kind?: string
          mime_type?: string
          org_id?: string
          signage_item_id?: string | null
          size_bytes?: number
          storage_path?: string
          surface_id?: string | null
          thumb_path?: string | null
          updated_at?: string
          version_no?: number
          view_path?: string | null
          wall_id?: string
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wall_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_files_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_files_signage_item_id_fkey"
            columns: ["signage_item_id"]
            isOneToOne: false
            referencedRelation: "wall_signage_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_files_surface_id_fkey"
            columns: ["surface_id"]
            isOneToOne: false
            referencedRelation: "wall_surfaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_files_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_installations: {
        Row: {
          created_at: string
          installed_by: string | null
          installed_on: string | null
          org_id: string
          updated_at: string
          updated_by: string | null
          wall_id: string
        }
        Insert: {
          created_at?: string
          installed_by?: string | null
          installed_on?: string | null
          org_id: string
          updated_at?: string
          updated_by?: string | null
          wall_id: string
        }
        Update: {
          created_at?: string
          installed_by?: string | null
          installed_on?: string | null
          org_id?: string
          updated_at?: string
          updated_by?: string | null
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_installations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_installations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_installations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_installations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_installations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_installations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_installations_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: true
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_member_teams: {
        Row: {
          created_at: string
          id: string
          org_id: string
          team_id: string
          updated_at: string
          wall_member_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          team_id: string
          updated_at?: string
          wall_member_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          team_id?: string
          updated_at?: string
          wall_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_member_teams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_member_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "wall_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_member_teams_wall_member_id_fkey"
            columns: ["wall_member_id"]
            isOneToOne: false
            referencedRelation: "wall_members"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_members: {
        Row: {
          created_at: string
          id: string
          is_admin: boolean
          membership_id: string
          org_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_admin?: boolean
          membership_id: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_admin?: boolean
          membership_id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_members_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_members_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_members_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_members_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_members_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_services: {
        Row: {
          created_at: string
          id: string
          org_id: string
          provider: string | null
          provider_name: string | null
          service: string
          status: string
          updated_at: string
          updated_by: string | null
          wall_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          provider?: string | null
          provider_name?: string | null
          service: string
          status: string
          updated_at?: string
          updated_by?: string | null
          wall_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          provider?: string | null
          provider_name?: string | null
          service?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_services_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_services_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_services_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_signage_items: {
        Row: {
          arrival: string
          content: string | null
          created_at: string
          created_by: string | null
          height_in: number | null
          id: string
          org_id: string
          position: number
          quantity: number
          render_no: string | null
          store_label: string | null
          type_id: string | null
          updated_at: string
          wall_id: string
          width_in: number | null
        }
        Insert: {
          arrival?: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          height_in?: number | null
          id?: string
          org_id: string
          position: number
          quantity?: number
          render_no?: string | null
          store_label?: string | null
          type_id?: string | null
          updated_at?: string
          wall_id: string
          width_in?: number | null
        }
        Update: {
          arrival?: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          height_in?: number | null
          id?: string
          org_id?: string
          position?: number
          quantity?: number
          render_no?: string | null
          store_label?: string | null
          type_id?: string | null
          updated_at?: string
          wall_id?: string
          width_in?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wall_signage_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_signage_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_signage_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_signage_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_signage_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_signage_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_signage_items_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "wall_signage_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_signage_items_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_plaques: {
        Row: {
          art_path: string
          coating: string
          created_at: string
          file_name: string
          id: string
          org_id: string
          profile: string
          size_bytes: number
          species: string
          texture: string
          thumb_path: string
          updated_at: string
        }
        Insert: {
          art_path: string
          coating?: string
          created_at?: string
          file_name: string
          id?: string
          org_id: string
          profile: string
          size_bytes: number
          species: string
          texture?: string
          thumb_path: string
          updated_at?: string
        }
        Update: {
          art_path?: string
          coating?: string
          created_at?: string
          file_name?: string
          id?: string
          org_id?: string
          profile?: string
          size_bytes?: number
          species?: string
          texture?: string
          thumb_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_plaques_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_signage_types: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string
          sort: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id: string
          sort?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_signage_types_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_step_definitions: {
        Row: {
          created_at: string
          id: string
          key: string
          name: string
          org_id: string
          sla_days: number
          step_no: number
          team_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          name: string
          org_id: string
          sla_days?: number
          step_no: number
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          name?: string
          org_id?: string
          sla_days?: number
          step_no?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_step_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_step_definitions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "wall_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_approval_rounds: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          brought_over: boolean
          created_at: string
          files: Json
          id: string
          org_id: string
          round_no: number
          sent_at: string
          sent_by: string | null
          updated_at: string
          wall_id: string
          words: string | null
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          brought_over?: boolean
          created_at?: string
          files?: Json
          id?: string
          org_id: string
          round_no: number
          sent_at?: string
          sent_by?: string | null
          updated_at?: string
          wall_id: string
          words?: string | null
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          brought_over?: boolean
          created_at?: string
          files?: Json
          id?: string
          org_id?: string
          round_no?: number
          sent_at?: string
          sent_by?: string | null
          updated_at?: string
          wall_id?: string
          words?: string | null
        }
        Relationships: []
      }
      wall_folders: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          org_id: string
          parent_id: string | null
          updated_at: string
          wall_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          name: string
          org_id: string
          parent_id?: string | null
          updated_at?: string
          wall_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          org_id?: string
          parent_id?: string | null
          updated_at?: string
          wall_id?: string
        }
        Relationships: []
      }
      wall_flow_backup: {
        Row: {
          created_at: string
          data: Json
          id: number
          org_id: string
          updated_at: string
          what: string
        }
        Insert: {
          created_at?: string
          data: Json
          id?: never
          org_id: string
          updated_at?: string
          what: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: never
          org_id?: string
          updated_at?: string
          what?: string
        }
        Relationships: []
      }
      wall_step_people: {
        Row: {
          added_at: string
          added_by: string | null
          created_at: string
          id: string
          membership_id: string
          org_id: string
          removed_at: string | null
          step_no: number
          told_at: string | null
          updated_at: string
          wall_id: string
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          created_at?: string
          id?: string
          membership_id: string
          org_id: string
          removed_at?: string | null
          step_no: number
          told_at?: string | null
          updated_at?: string
          wall_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          created_at?: string
          id?: string
          membership_id?: string
          org_id?: string
          removed_at?: string | null
          step_no?: number
          told_at?: string | null
          updated_at?: string
          wall_id?: string
        }
        Relationships: []
      }
      wall_steps: {
        Row: {
          created_at: string
          due_date: string | null
          finished_at: string | null
          finished_by: string | null
          id: string
          org_id: string
          skip_reason: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["wall_step_status"]
          step_no: number
          updated_at: string
          wall_id: string
        }
        Insert: {
          created_at?: string
          due_date?: string | null
          finished_at?: string | null
          finished_by?: string | null
          id?: string
          org_id: string
          skip_reason?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["wall_step_status"]
          step_no: number
          updated_at?: string
          wall_id: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          finished_at?: string | null
          finished_by?: string | null
          id?: string
          org_id?: string
          skip_reason?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["wall_step_status"]
          step_no?: number
          updated_at?: string
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_steps_finished_by_fkey"
            columns: ["finished_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_steps_finished_by_fkey"
            columns: ["finished_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_steps_finished_by_fkey"
            columns: ["finished_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_steps_finished_by_fkey"
            columns: ["finished_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_steps_finished_by_fkey"
            columns: ["finished_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_steps_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_steps_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_surfaces: {
        Row: {
          created_at: string
          created_by: string | null
          depth_in: number | null
          height_in: number | null
          id: string
          kind: string
          name: string
          notes: string | null
          org_id: string
          position: number
          updated_at: string
          wall_id: string
          width_in: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          depth_in?: number | null
          height_in?: number | null
          id?: string
          kind?: string
          name: string
          notes?: string | null
          org_id: string
          position: number
          updated_at?: string
          wall_id: string
          width_in?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          depth_in?: number | null
          height_in?: number | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          org_id?: string
          position?: number
          updated_at?: string
          wall_id?: string
          width_in?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "wall_surfaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_surfaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_surfaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_surfaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_surfaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_surfaces_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_surfaces_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_takeoff_line_defaults: {
        Row: {
          action: string
          created_at: string
          id: string
          label: string
          member_id: string | null
          org_id: string
          position: number
          updated_at: string
        }
        Insert: {
          action?: string
          created_at?: string
          id?: string
          label: string
          member_id?: string | null
          org_id: string
          position: number
          updated_at?: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          label?: string
          member_id?: string | null
          org_id?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_takeoff_line_defaults_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_line_defaults_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_line_defaults_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_takeoff_line_defaults_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_takeoff_line_defaults_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_takeoff_line_defaults_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_takeoff_lines: {
        Row: {
          action: string
          checked_at: string | null
          checked_by: string | null
          checked_name: string | null
          created_at: string
          id: string
          label: string
          member_id: string | null
          org_id: string
          position: number
          updated_at: string
          wall_id: string
        }
        Insert: {
          action?: string
          checked_at?: string | null
          checked_by?: string | null
          checked_name?: string | null
          created_at?: string
          id?: string
          label: string
          member_id?: string | null
          org_id: string
          position: number
          updated_at?: string
          wall_id: string
        }
        Update: {
          action?: string
          checked_at?: string | null
          checked_by?: string | null
          checked_name?: string | null
          created_at?: string
          id?: string
          label?: string
          member_id?: string | null
          org_id?: string
          position?: number
          updated_at?: string
          wall_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_takeoff_lines_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_takeoff_lines_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_teams: {
        Row: {
          created_at: string
          id: string
          key: string
          name: string
          org_id: string
          sort: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          name: string
          org_id: string
          sort?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          name?: string
          org_id?: string
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_teams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      walls: {
        Row: {
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          store_city: string | null
          store_state: string | null
          store_street: string | null
          store_zip: string | null
          account_id: string
          archived_at: string | null
          archived_by: string | null
          code: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          display_type: string | null
          id: string
          legacy_id: string | null
          legacy_label: string | null
          next_action: string | null
          org_id: string
          owner_id: string | null
          priority: boolean
          rendering_status: string
          rendering_status_at: string | null
          rendering_status_by: string | null
          request_notes: string | null
          sales_rep_id: string | null
          takeoff_lines_made_at: string | null
          takeoff_status: string
          takeoff_status_at: string | null
          takeoff_status_by: string | null
          takeoff_status_note: string | null
          target_deadline: string | null
          updated_at: string
        }
        Insert: {
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          store_city?: string | null
          store_state?: string | null
          store_street?: string | null
          store_zip?: string | null
          account_id: string
          archived_at?: string | null
          archived_by?: string | null
          code?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          display_type?: string | null
          id?: string
          legacy_id?: string | null
          legacy_label?: string | null
          next_action?: string | null
          org_id: string
          owner_id?: string | null
          priority?: boolean
          rendering_status?: string
          rendering_status_at?: string | null
          rendering_status_by?: string | null
          request_notes?: string | null
          sales_rep_id?: string | null
          takeoff_lines_made_at?: string | null
          takeoff_status?: string
          takeoff_status_at?: string | null
          takeoff_status_by?: string | null
          takeoff_status_note?: string | null
          target_deadline?: string | null
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          store_city?: string | null
          store_state?: string | null
          store_street?: string | null
          store_zip?: string | null
          account_id?: string
          archived_at?: string | null
          archived_by?: string | null
          code?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          display_type?: string | null
          id?: string
          legacy_id?: string | null
          legacy_label?: string | null
          next_action?: string | null
          org_id?: string
          owner_id?: string | null
          priority?: boolean
          rendering_status?: string
          rendering_status_at?: string | null
          rendering_status_by?: string | null
          request_notes?: string | null
          sales_rep_id?: string | null
          takeoff_lines_made_at?: string | null
          takeoff_status?: string
          takeoff_status_at?: string | null
          takeoff_status_by?: string | null
          takeoff_status_note?: string | null
          target_deadline?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "walls_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "walls_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_rendering_status_by_fkey"
            columns: ["rendering_status_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_rendering_status_by_fkey"
            columns: ["rendering_status_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_rendering_status_by_fkey"
            columns: ["rendering_status_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_rendering_status_by_fkey"
            columns: ["rendering_status_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_rendering_status_by_fkey"
            columns: ["rendering_status_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "walls_takeoff_status_by_fkey"
            columns: ["takeoff_status_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "walls_takeoff_status_by_fkey"
            columns: ["takeoff_status_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "walls_takeoff_status_by_fkey"
            columns: ["takeoff_status_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "walls_takeoff_status_by_fkey"
            columns: ["takeoff_status_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walls_takeoff_status_by_fkey"
            columns: ["takeoff_status_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
    }
    Views: {
      account_material_evidence: {
        Row: {
          account_id: string | null
          lf: number | null
          period: string | null
        }
        Relationships: []
      }
      account_rollout_status: {
        Row: {
          account_id: string | null
          display_wall_state:
            | Database["public"]["Enums"]["rollout_gate_state"]
            | null
          gates_done: number | null
          material_state:
            | Database["public"]["Enums"]["rollout_gate_state"]
            | null
          merchandiser_state:
            | Database["public"]["Enums"]["rollout_gate_state"]
            | null
          name: string | null
          notes: string | null
          org_id: string | null
          owner_id: string | null
          parent_account_id: string | null
          pk_count: number | null
          pk_state: Database["public"]["Enums"]["rollout_gate_state"] | null
          product: string | null
          territory_id: string | null
          updated_at: string | null
          updated_by: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_rollout_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_activity: {
        Row: {
          activity_count: number | null
          activity_type: Database["public"]["Enums"]["activity_type"] | null
          org_id: string | null
          owner_id: string | null
          planned_count: number | null
          territory_id: string | null
          week_start: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "accounts_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      dashboard_customer_sales: {
        Row: {
          customer_id: string | null
          customer_name: string | null
          customer_type: string | null
          open_qty: number | null
          open_value: number | null
          org_id: string | null
          out_qty: number | null
          out_value: number | null
          owner_id: string | null
          unit: string | null
          won_qty: number | null
          won_value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      dashboard_network_growth: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"] | null
          new_accounts: number | null
          org_id: string | null
          week_start: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_pipeline: {
        Row: {
          oldest_updated_at: string | null
          opportunity_count: number | null
          org_id: string | null
          owner_id: string | null
          stage: Database["public"]["Enums"]["opportunity_stage"] | null
          territory_id: string | null
          total_value: number | null
          weighted_value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "opportunities_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_plan_by_channel: {
        Row: {
          account_id: string | null
          account_name: string | null
          account_type: Database["public"]["Enums"]["account_type"] | null
          distributor_id: string | null
          distributor_name: string | null
          distributor_options: number | null
          org_id: string | null
          owner_id: string | null
          planned_done: number | null
          planned_missed: number | null
          planned_owed: number | null
          planned_total: number | null
          week_start: string | null
        }
        Relationships: [
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_material_evidence"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_rollout_status"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_customer_sales"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "dashboard_won_monthly"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_display_not_verified"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_new_account_no_follow_up"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_no_champion"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "exception_strategic_account_quiet"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_house_periods"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["dealer_id"]
          },
          {
            foreignKeyName: "next_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["distributor_id"]
          },
          {
            foreignKeyName: "next_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      dashboard_planned_vs_actual: {
        Row: {
          org_id: string | null
          owner_id: string | null
          planned_done: number | null
          planned_total: number | null
          unplanned: number | null
          week_start: string | null
        }
        Relationships: []
      }
      dashboard_relationship_growth: {
        Row: {
          new_relationships: number | null
          org_id: string | null
          relationship_type:
            | Database["public"]["Enums"]["relationship_type"]
            | null
          week_start: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_relationships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_rep_scorecard: {
        Row: {
          activities_30d: number | null
          last_activity_at: string | null
          membership_id: string | null
          open_next_actions: number | null
          open_opportunities: number | null
          org_id: string | null
          overdue_next_actions: number | null
          pipeline_value: number | null
          quotes_outstanding: number | null
          rep_name: string | null
          territory_id: string | null
          territory_name: string | null
          weighted_value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "dashboard_territory"
            referencedColumns: ["territory_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_periods"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["region_id"]
          },
          {
            foreignKeyName: "memberships_territory_id_fkey"
            columns: ["territory_id"]
            isOneToOne: false
            referencedRelation: "territories"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_rollout: {
        Row: {
          branches: number | null
          display_wall_done: number | null
          display_wall_pending: number | null
          fully_through: number | null
          material_done: number | null
          material_pending: number | null
          merchandiser_done: number | null
          merchandiser_pending: number | null
          not_started: number | null
          org_id: string | null
          pk_done: number | null
          pk_pending: number | null
          pk_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_stage_flow: {
        Row: {
          advanced: number | null
          created: number | null
          lost: number | null
          org_id: string | null
          owner_id: string | null
          week_start: string | null
          won: number | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "opportunity_stage_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_territory: {
        Row: {
          account_count: number | null
          accounts_with_activity_30d: number | null
          open_opportunities: number | null
          org_id: string | null
          pipeline_value: number | null
          project_count: number | null
          strategic_accounts: number | null
          territory_id: string | null
          territory_name: string | null
        }
        Insert: {
          account_count?: never
          accounts_with_activity_30d?: never
          open_opportunities?: never
          org_id?: string | null
          pipeline_value?: never
          project_count?: never
          strategic_accounts?: never
          territory_id?: string | null
          territory_name?: string | null
        }
        Update: {
          account_count?: never
          accounts_with_activity_30d?: never
          open_opportunities?: never
          org_id?: string | null
          pipeline_value?: never
          project_count?: never
          strategic_accounts?: never
          territory_id?: string | null
          territory_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "territories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_won_monthly: {
        Row: {
          customer_id: string | null
          customer_name: string | null
          customer_type: string | null
          deals: number | null
          month: string | null
          org_id: string | null
          owner_id: string | null
          unit: string | null
          won_qty: number | null
          won_value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_contractor_relationship_stale: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_relationships_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "account_relationships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exception_display_not_verified: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_new_account_no_follow_up: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_next_week_not_planned: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exception_no_champion: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Insert: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Update: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_opportunity_no_next_action: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Insert: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Update: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_opportunity_stale: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_overdue_follow_up: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Insert: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: never
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Update: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: never
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "next_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_project_no_dealer: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Insert: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Update: {
          detail?: never
          exception_type?: never
          org_id?: string | null
          owner_membership_id?: string | null
          since?: string | null
          subject_id?: string | null
          subject_type?: never
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exception_quote_no_follow_up: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exception_strategic_account_quiet: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_membership_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      exceptions: {
        Row: {
          detail: string | null
          exception_type: string | null
          org_id: string | null
          owner_membership_id: string | null
          since: string | null
          subject_id: string | null
          subject_type: string | null
          title: string | null
        }
        Relationships: []
      }
      rep_effort: {
        Row: {
          account_id: string | null
          happened_at: string | null
          kind: string | null
          membership_id: string | null
          org_id: string | null
        }
        Relationships: []
      }
      routine_items: {
        Row: {
          account_id: string | null
          account_name: string | null
          action: string | null
          context_date: string | null
          due_date: string | null
          item_id: string | null
          kind: string | null
          org_id: string | null
          owner_membership_id: string | null
        }
        Relationships: []
      }
      sell_through_house_periods: {
        Row: {
          distributor_id: string | null
          distributor_name: string | null
          org_id: string | null
          period: string | null
          period_kind: Database["public"]["Enums"]["sell_period_kind"] | null
          quantity: number | null
          unit: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sell_through_latest_period: {
        Row: {
          org_id: string | null
          period: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sell_through_periods: {
        Row: {
          org_id: string | null
          period: string | null
          period_kind: Database["public"]["Enums"]["sell_period_kind"] | null
          product_line: string | null
          quantity: number | null
          region_id: string | null
          region_name: string | null
          row_count: number | null
          unit: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sell_through_rows: {
        Row: {
          branch_city: string | null
          branch_id: string | null
          branch_name: string | null
          branch_state: string | null
          dealer_id: string | null
          dealer_label: string | null
          dealer_name: string | null
          detail: string | null
          distributor_id: string | null
          distributor_name: string | null
          house_account_kind: string | null
          is_house_account: boolean | null
          ly_quantity: number | null
          market_owner_id: string | null
          market_owner_name: string | null
          org_id: string | null
          period: string | null
          period_kind: Database["public"]["Enums"]["sell_period_kind"] | null
          product: string | null
          product_line: string | null
          quantity: number | null
          region_id: string | null
          region_name: string | null
          rep_id: string | null
          rep_name: string | null
          row_id: string | null
          unit: string | null
          value: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sell_through_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_review_new_objects: {
        Row: {
          created_at: string | null
          name: string | null
          object_id: string | null
          object_type: string | null
          org_id: string | null
          owner_id: string | null
        }
        Relationships: []
      }
      weekly_review_recent_activity: {
        Row: {
          account_name: string | null
          account_type: Database["public"]["Enums"]["account_type"] | null
          activity_id: string | null
          activity_type: Database["public"]["Enums"]["activity_type"] | null
          commercial_potential: string | null
          follow_up_required: boolean | null
          key_information: string | null
          occurred_at: string | null
          org_id: string | null
          outcomes: Database["public"]["Enums"]["activity_outcome"][] | null
          owner_id: string | null
          was_planned: boolean | null
          week_start: string | null
          what_happened: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
      weekly_review_upcoming: {
        Row: {
          account_name: string | null
          action: string | null
          due_date: string | null
          next_action_id: string | null
          objective: Database["public"]["Enums"]["visit_objective"] | null
          opportunity_name: string | null
          org_id: string | null
          owner_id: string | null
          week_start: string | null
        }
        Relationships: [
          {
            foreignKeyName: "next_actions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "dashboard_rep_scorecard"
            referencedColumns: ["membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["owner_membership_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "exception_next_week_not_planned"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "next_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "sell_through_rows"
            referencedColumns: ["market_owner_id"]
          },
        ]
      }
    }
    Functions: {
      account_already_here: {
        Args: { p_city?: string; p_name: string; p_state?: string }
        Returns: {
          city: string
          mine: boolean
          name: string
          rep_name: string
          state: string
        }[]
      }
      account_give_to: {
        Args: { p_account_id: string; p_owner_id: string }
        Returns: undefined
      }
      account_comments: {
        Args: { p_account_id: string }
        Returns: {
          body: string
          by_name: string | null
          created_at: string
          created_via: string | null
          id: string
          mine: boolean
        }[]
      }
      account_history: {
        Args: { p_account_id?: string; p_since?: string }
        Returns: {
          account_id: string
          activity_type: string
          by_name: string | null
          created_via: string | null
          id: string
          key_information: string | null
          mine: boolean
          occurred_at: string
          what_happened: string | null
        }[]
      }
      create_opportunity_with_action: {
        Args: { p_next_action: Json; p_opportunity: Json }
        Returns: undefined
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      cancel_event: { Args: { p_id: string }; Returns: undefined }
      dealer_comments: {
        Args: never
        Returns: {
          account_id: string
          body: string
          by_name: string | null
          created_at: string
          id: string
          mine: boolean
          total: number
          unread: number
        }[]
      }
      dealer_comments_seen: { Args: { p_note_id: string }; Returns: undefined }
      dealer_priorities: {
        Args: { p_today: string }
        Returns: {
          account_id: string
          display_since: string | null
          holders: string[]
          late: number
          samples_since: string | null
          since: string | null
        }[]
      }
      dealer_next_actions: {
        Args: { p_account_id: string; p_since?: string }
        Returns: {
          account_id: string
          action: string
          activity_id: string | null
          completed_at: string | null
          created_at: string
          created_via: string | null
          due_date: string
          due_time: string | null
          id: string
          kind: string | null
          may_write: boolean
          mine: boolean
          objective: string | null
          opportunity_id: string | null
          owner_id: string | null
          owner_name: string | null
          priority: string | null
          updated_at: string
        }[]
      }
      dealer_file_coverage: {
        Args: never
        Returns: { distributor_id: string; last_period: string }[]
      }
      get_integration_secret: { Args: { p_ref: string }; Returns: string }
      hubspot_apply_deal: {
        Args: {
          p_opportunity_id: string
          p_org_id: string
          p_patch: Json
          p_review_action: Json
        }
        Returns: undefined
      }
      load_branch_sheet: {
        Args: { p_rows: Json; p_upload: Json }
        Returns: string
      }
      opening_assign: {
        Args: { p_opening_id: string; p_owner_id: string }
        Returns: undefined
      }
      opening_board: {
        Args: { p_owner_id?: string; p_unassigned?: boolean }
        Returns: Json
      }
      opening_for_account: { Args: { p_account_id: string }; Returns: Json }
      opening_help_answer: {
        Args: { p_answer: string; p_help_id: string }
        Returns: undefined
      }
      opening_help_ask: {
        Args: { p_item_id: string; p_note?: string; p_reason: string }
        Returns: string
      }
      opening_help_mail: { Args: { p_help_id: string }; Returns: Json }
      opening_help_open: { Args: never; Returns: Json }
      opening_help_take: { Args: { p_help_id: string }; Returns: undefined }
      opening_help_withdraw: { Args: { p_help_id: string }; Returns: undefined }
      opening_item_due: {
        Args: { p_due_date: string; p_due_time?: string; p_item_id: string }
        Returns: string
      }
      opening_item_set: {
        Args: { p_done: boolean; p_item_id: string }
        Returns: Json
      }
      opening_name_contact: {
        Args: {
          p_contact_id?: string
          p_email?: string
          p_item_id: string
          p_job_title?: string
          p_name?: string
          p_phone?: string
        }
        Returns: string
      }
      opening_start: {
        Args: { p_account_id: string; p_owner_id?: string }
        Returns: string
      }
      opening_summary: { Args: never; Returns: Json }
      pk_board_items: {
        Args: never
        Returns: {
          account_id: string | null
          action: string
          activity_id: string | null
          calendar_event_id: string | null
          calendar_origin: string | null
          completed_at: string | null
          counterparty_account_id: string | null
          created_at: string
          created_via: string | null
          due_date: string
          due_time: string | null
          duration_minutes: number | null
          entered_by: string | null
          hubspot_id: string | null
          id: string
          important: boolean | null
          item_type: Database["public"]["Enums"]["next_action_type"] | null
          kind: Database["public"]["Enums"]["next_action_kind"] | null
          last_changed_at: string | null
          last_changed_by: string | null
          objective: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail: string | null
          opening_item_id: string | null
          opportunity_id: string | null
          org_id: string
          owner_id: string
          priority: Database["public"]["Enums"]["next_action_priority"] | null
          priority_days: number | null
          progress: Database["public"]["Enums"]["next_action_progress"]
          project_id: string | null
          source: Database["public"]["Enums"]["next_action_source"]
          source_ref: string | null
          time_zone: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "next_actions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      pk_board_visits: {
        Args: never
        Returns: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          commercial_potential: string | null
          created_at: string
          created_via: string | null
          follow_up_required: boolean
          hubspot_id: string | null
          id: string
          key_information: string | null
          location: string | null
          objective: Database["public"]["Enums"]["visit_objective"] | null
          objective_detail: string | null
          occurred_at: string
          opportunity_id: string | null
          org_id: string
          outcomes: Database["public"]["Enums"]["activity_outcome"][]
          owner_id: string
          planned_action_id: string | null
          primary_account_id: string
          purpose: string | null
          updated_at: string
          was_planned: boolean
          what_happened: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "activities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      pk_dealer_names: {
        Args: { p_activity_ids: string[] }
        Returns: {
          activity_id: string
          dealer_name: string
        }[]
      }
      pk_member_names: {
        Args: never
        Returns: {
          full_name: string
          id: string
          role: string
          status: string
        }[]
      }
      set_active_org: { Args: { p_org_id: string }; Returns: undefined }
      territory_for_state: {
        Args: { p_org: string; p_state: string }
        Returns: string
      }
      wall_account_add: {
        Args: { p_city: string; p_name: string; p_state: string }
        Returns: Json
      }
      wall_account_search: {
        Args: { p_q: string }
        Returns: {
          address: string
          city: string
          id: string
          name: string
          owner_id: string
          parent_name: string
          region: string
          state: string
        }[]
      }
      wall_board: {
        Args: { p_include_archived?: boolean }
        Returns: {
          account_city: string
          account_id: string
          account_name: string
          account_state: string
          archived_at: string
          code: string
          completed_at: string
          created_at: string
          current_people: Json
          current_step_due: string
          current_step_no: number
          current_step_started_at: string
          id: string
          last_change_at: string
          legacy_label: string
          owner_id: string
          parent_name: string
          priority: boolean
          region: string
          steps: Json
          target_deadline: string
          with_me: boolean
        }[]
      }
      wall_create: {
        Args: {
          p_account_id: string
          p_contact?: Json
          p_display_type?: string
          p_owner_id?: string
          p_priority?: boolean
          p_target_deadline?: string
        }
        Returns: string
      }
      wall_delivery_set: {
        Args: { p_patch: Json; p_wall_id: string }
        Returns: undefined
      }
      wall_delete: {
        Args: { p_code: string; p_wall_id: string }
        Returns: string[]
      }
      wall_detail: { Args: { p_wall_id: string }; Returns: Json }
      wall_distributor_branches: {
        Args: never
        Returns: {
          id: string
          label: string
        }[]
      }
      wall_checklist_approve: {
        Args: { p_file_id: string; p_name: string }
        Returns: undefined
      }
      wall_checklist_unapprove: {
        Args: { p_file_id: string }
        Returns: undefined
      }
      wall_file_add: {
        Args: {
          p_ext: string
          p_file_name: string
          p_folder_id?: string
          p_has_view: boolean
          p_height_px: number
          p_id: string
          p_kind: string
          p_mime_type: string
          p_replaces_id?: string
          p_size_bytes: number
          p_surface_id: string
          p_wall_id: string
          p_width_px: number
        }
        Returns: string
      }
      wall_file_move: {
        Args: { p_file_id: string; p_kind: string }
        Returns: undefined
      }
      wall_file_remove: { Args: { p_file_id: string }; Returns: string[] }
      wall_finish: { Args: { p_wall_id: string }; Returns: undefined }
      wall_folder_create: {
        Args: {
          p_kind: string
          p_name: string
          p_parent_id: string
          p_wall_id: string
        }
        Returns: string
      }
      wall_folder_delete: {
        Args: {
          p_docs: number
          p_files?: number
          p_folder_id: string
          p_folders: number
        }
        Returns: string[]
      }
      wall_folder_ensure: {
        Args: {
          p_kind: string
          p_parent_id: string
          p_path: string[]
          p_wall_id: string
        }
        Returns: string
      }
      wall_folder_move: {
        Args: {
          p_doc_ids: string[]
          p_folder_ids: string[]
          p_kind: string
          p_to: string
          p_wall_id: string
        }
        Returns: number
      }
      wall_folder_remove: { Args: { p_folder_id: string }; Returns: undefined }
      wall_folder_rename: {
        Args: { p_folder_id: string; p_name: string }
        Returns: undefined
      }
      wall_installation_set: {
        Args: { p_patch: Json; p_wall_id: string }
        Returns: undefined
      }
      wall_invitation_cancel: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      wall_invite: {
        Args: {
          p_email: string
          p_full_name: string
          p_is_admin: boolean
          p_team_ids: string[]
        }
        Returns: Json
      }
      wall_me: { Args: never; Returns: Json }
      wall_member_remove: {
        Args: { p_membership_id: string }
        Returns: undefined
      }
      wall_member_set: {
        Args: {
          p_is_admin: boolean
          p_membership_id: string
          p_team_ids: string[]
        }
        Returns: undefined
      }
      wall_people: {
        Args: never
        Returns: {
          active: boolean
          full_name: string
          is_admin: boolean
          is_member: boolean
          membership_id: string
          role: string
          team_ids: string[]
        }[]
      }
      wall_roster: { Args: never; Returns: Json }
      wall_approval_answer: {
        Args: { p_answer: string; p_wall_id: string; p_words?: string }
        Returns: undefined
      }
      wall_approval_send: { Args: { p_wall_id: string }; Returns: number }
      wall_service_set: {
        Args: { p_patch: Json; p_service: string; p_wall_id: string }
        Returns: undefined
      }
      wall_selection_delete: {
        Args: {
          p_doc_ids: string[]
          p_docs: number
          p_files: number
          p_folder_ids: string[]
          p_folders: number
          p_kind: string
          p_wall_id: string
        }
        Returns: string[]
      }
      wall_signage_file_link: {
        Args: { p_file_id: string; p_item_id: string }
        Returns: undefined
      }
      wall_signage_remove: { Args: { p_item_id: string }; Returns: undefined }
      wall_signage_save: {
        Args: { p_item_id: string; p_patch: Json; p_wall_id: string }
        Returns: string
      }
      wall_signs_read: {
        Args: { p_file?: string | null; p_rows: Json; p_wall_id: string }
        Returns: number
      }
      wall_step_action: {
        Args: {
          p_action: string
          p_key?: string | null
          p_reason?: string
          p_step_no: number
          p_wall_id: string
        }
        Returns: undefined
      }
      wall_orders_make: {
        Args: { p_wall_id: string }
        Returns: number
      }
      wall_order_save: {
        Args: { p_order_id: string | null; p_patch: Json; p_wall_id: string }
        Returns: string
      }
      wall_order_arrived: {
        Args: { p_on: string | null; p_order_id: string }
        Returns: undefined
      }
      wall_order_remove: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      wall_quote_save: {
        Args: {
          p_file_name: string
          p_orders: Json
          p_path: string
          p_quote_no: string
          p_ready_on: string | null
          p_wall_id: string
        }
        Returns: string
      }
      wall_production_note: {
        Args: { p_note: string; p_wall_id: string }
        Returns: undefined
      }
      wall_step_note_set: {
        Args: { p_note: string; p_step_no: number; p_wall_id: string }
        Returns: undefined
      }
      wall_step_people_set: {
        Args: { p_key?: string | null; p_people: string[]; p_step_no: number; p_wall_id: string }
        Returns: undefined
      }
      wall_step_due: {
        Args: { p_due: string; p_key?: string | null; p_step_no: number; p_wall_id: string }
        Returns: undefined
      }
      wall_surface_remove: { Args: { p_surface_id: string }; Returns: string[] }
      wall_surface_save: {
        Args: { p_patch: Json; p_surface_id: string; p_wall_id: string }
        Returns: string
      }
      wall_takeoff_line_remove: {
        Args: { p_line_id: string }
        Returns: undefined
      }
      wall_takeoff_line_save: {
        Args: { p_line_id: string; p_patch: Json; p_wall_id: string }
        Returns: string
      }
      wall_takeoff_note: {
        Args: { p_note: string; p_wall_id: string }
        Returns: undefined
      }
      wall_takeoff_status: {
        Args: { p_status: string; p_wall_id: string }
        Returns: undefined
      }
      wall_takeoff_tick: {
        Args: { p_checked: boolean; p_line_id: string }
        Returns: undefined
      }
      wall_update: {
        Args: { p_patch: Json; p_wall_id: string }
        Returns: undefined
      }
    }
    Enums: {
      account_type:
        | "DISTRIBUTOR"
        | "DEALER"
        | "CONTRACTOR"
        | "ARCHITECT"
        | "BUILDER"
        | "OTHER"
      activity_account_role: "PRIMARY" | "INVOLVED"
      activity_outcome:
        | "RELATIONSHIP_DEVELOPMENT"
        | "OPPORTUNITY_IDENTIFIED"
        | "PROJECT_IDENTIFIED"
        | "QUOTE_REQUESTED"
        | "SAMPLE_REQUESTED"
        | "TECHNICAL_SUPPORT_NEEDED"
        | "TRAINING_NEEDED"
        | "NO_IMMEDIATE_OPPORTUNITY"
      activity_type:
        | "DEALER_VISIT"
        | "DISTRIBUTOR_VISIT"
        | "CONTRACTOR_MEETING"
        | "ARCHITECT_MEETING"
        | "JOBSITE_VISIT"
        | "PK_TRAINING"
        | "PHONE_CALL"
        | "QUOTE_FOLLOWUP"
        | "SAMPLE_FOLLOWUP"
        | "EMAIL"
        | "OTHER"
      attachment_classification:
        | "QUOTE"
        | "SPEC_SHEET"
        | "DRAWING"
        | "SUBMITTAL"
        | "PHOTO"
        | "INVOICE"
        | "OTHER"
      candidate_source: "MANUAL" | "VOICE" | "BUSINESS_CARD" | "EMAIL_METADATA"
      candidate_status: "PENDING" | "CONFIRMED" | "MERGED" | "DISCARDED"
      email_direction: "INBOUND" | "OUTBOUND"
      influence_level: "LOW" | "MEDIUM" | "HIGH" | "DECISION_MAKER"
      integration_provider:
        | "anthropic"
        | "openai"
        | "google"
        | "workspace"
        | "hubspot"
      membership_role: "rep" | "manager" | "admin" | "support" | "wall"
      membership_status: "active" | "suspended"
      next_action_kind:
        | "VISIT"
        | "CALL"
        | "MEETING"
        | "SAMPLE_FOLLOW_UP"
        | "QUOTE_FOLLOW_UP"
        | "DISPLAY_CHECK"
        | "OTHER"
      next_action_priority: "DO_NOW" | "PLAN" | "DELEGATE" | "ELIMINATE"
      next_action_progress:
        | "NOT_STARTED"
        | "WORKING_ON_IT"
        | "WAITING"
        | "STUCK"
        | "DONE"
      next_action_source:
        | "MANUAL"
        | "VOICE"
        | "VISIT_CAPTURE"
        | "EMAIL_AI"
        | "EMAIL_BACKFILL"
      next_action_type:
        | "ACTION"
        | "COORDINATE"
        | "FOLLOW_UP"
        | "PROMISE"
        | "DEADLINE"
      opportunity_stage:
        | "IDENTIFIED"
        | "QUALIFIED"
        | "DEVELOPMENT"
        | "QUOTE"
        | "DECISION"
        | "WON"
        | "LOST"
        | "ON_HOLD"
      org_status: "active" | "suspended"
      project_stakeholder_role:
        | "ARCHITECT"
        | "CONTRACTOR"
        | "BUILDER"
        | "DEVELOPER"
        | "DEALER"
        | "DISTRIBUTOR"
        | "OTHER"
      project_status:
        | "PLANNING"
        | "DESIGN"
        | "BIDDING"
        | "UNDER_CONSTRUCTION"
        | "COMPLETED"
        | "ON_HOLD"
        | "CANCELLED"
      relationship_state: "ACTIVE" | "INACTIVE" | "UNCONFIRMED"
      relationship_status_value:
        | "PROSPECT"
        | "DEVELOPING"
        | "ESTABLISHED"
        | "AT_RISK"
        | "DORMANT"
      relationship_strength: "WEAK" | "MODERATE" | "STRONG"
      relationship_type:
        | "SUPPLIES"
        | "PURCHASES_FROM"
        | "WORKS_WITH"
        | "REFERRED_BY"
        | "REFERRED_TO"
        | "SPECIFIES_THROUGH"
        | "SUPPORTS"
        | "PREFERRED_PARTNER"
        | "INSTALLER_FOR"
        | "ARCHITECT_FOR"
        | "DEVELOPER_FOR"
      rollout_gate_state: "OK" | "PENDING" | "NO"
      sell_period_kind: "MONTH" | "YTD"
      strategic_importance: "STRATEGIC" | "HIGH" | "MEDIUM" | "LOW"
      visit_objective:
        | "COLLECT_QUOTE"
        | "MEET_CONTRACTOR"
        | "CONVERT_STOCKING_DEALER"
        | "FOLLOW_UP_LEAD"
        | "PK_DELIVERY"
        | "MERCHANDISING_CHECK"
        | "RELATIONSHIP_MAINTENANCE"
        | "OTHER"
      voice_capture_status:
        | "PENDING"
        | "UPLOADED"
        | "TRANSCRIBED"
        | "DRAFTED"
        | "REVIEWED"
        | "SENT"
        | "DISCARDED"
        | "FAILED"
      wall_step_status: "pending" | "in_progress" | "completed" | "skipped"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_type: [
        "DISTRIBUTOR",
        "DEALER",
        "CONTRACTOR",
        "ARCHITECT",
        "BUILDER",
        "OTHER",
      ],
      activity_account_role: ["PRIMARY", "INVOLVED"],
      activity_outcome: [
        "RELATIONSHIP_DEVELOPMENT",
        "OPPORTUNITY_IDENTIFIED",
        "PROJECT_IDENTIFIED",
        "QUOTE_REQUESTED",
        "SAMPLE_REQUESTED",
        "TECHNICAL_SUPPORT_NEEDED",
        "TRAINING_NEEDED",
        "NO_IMMEDIATE_OPPORTUNITY",
      ],
      activity_type: [
        "DEALER_VISIT",
        "DISTRIBUTOR_VISIT",
        "CONTRACTOR_MEETING",
        "ARCHITECT_MEETING",
        "JOBSITE_VISIT",
        "PK_TRAINING",
        "PHONE_CALL",
        "QUOTE_FOLLOWUP",
        "SAMPLE_FOLLOWUP",
        "EMAIL",
        "OTHER",
      ],
      attachment_classification: [
        "QUOTE",
        "SPEC_SHEET",
        "DRAWING",
        "SUBMITTAL",
        "PHOTO",
        "INVOICE",
        "OTHER",
      ],
      candidate_source: ["MANUAL", "VOICE", "BUSINESS_CARD", "EMAIL_METADATA"],
      candidate_status: ["PENDING", "CONFIRMED", "MERGED", "DISCARDED"],
      email_direction: ["INBOUND", "OUTBOUND"],
      influence_level: ["LOW", "MEDIUM", "HIGH", "DECISION_MAKER"],
      integration_provider: [
        "anthropic",
        "openai",
        "google",
        "workspace",
        "hubspot",
      ],
      membership_role: ["rep", "manager", "admin", "support", "wall"],
      membership_status: ["active", "suspended"],
      next_action_kind: [
        "VISIT",
        "CALL",
        "MEETING",
        "SAMPLE_FOLLOW_UP",
        "QUOTE_FOLLOW_UP",
        "DISPLAY_CHECK",
        "OTHER",
      ],
      next_action_priority: ["DO_NOW", "PLAN", "DELEGATE", "ELIMINATE"],
      next_action_progress: [
        "NOT_STARTED",
        "WORKING_ON_IT",
        "WAITING",
        "STUCK",
        "DONE",
      ],
      next_action_source: [
        "MANUAL",
        "VOICE",
        "VISIT_CAPTURE",
        "EMAIL_AI",
        "EMAIL_BACKFILL",
      ],
      next_action_type: [
        "ACTION",
        "COORDINATE",
        "FOLLOW_UP",
        "PROMISE",
        "DEADLINE",
      ],
      opportunity_stage: [
        "IDENTIFIED",
        "QUALIFIED",
        "DEVELOPMENT",
        "QUOTE",
        "DECISION",
        "WON",
        "LOST",
        "ON_HOLD",
      ],
      org_status: ["active", "suspended"],
      project_stakeholder_role: [
        "ARCHITECT",
        "CONTRACTOR",
        "BUILDER",
        "DEVELOPER",
        "DEALER",
        "DISTRIBUTOR",
        "OTHER",
      ],
      project_status: [
        "PLANNING",
        "DESIGN",
        "BIDDING",
        "UNDER_CONSTRUCTION",
        "COMPLETED",
        "ON_HOLD",
        "CANCELLED",
      ],
      relationship_state: ["ACTIVE", "INACTIVE", "UNCONFIRMED"],
      relationship_status_value: [
        "PROSPECT",
        "DEVELOPING",
        "ESTABLISHED",
        "AT_RISK",
        "DORMANT",
      ],
      relationship_strength: ["WEAK", "MODERATE", "STRONG"],
      relationship_type: [
        "SUPPLIES",
        "PURCHASES_FROM",
        "WORKS_WITH",
        "REFERRED_BY",
        "REFERRED_TO",
        "SPECIFIES_THROUGH",
        "SUPPORTS",
        "PREFERRED_PARTNER",
        "INSTALLER_FOR",
        "ARCHITECT_FOR",
        "DEVELOPER_FOR",
      ],
      rollout_gate_state: ["OK", "PENDING", "NO"],
      sell_period_kind: ["MONTH", "YTD"],
      strategic_importance: ["STRATEGIC", "HIGH", "MEDIUM", "LOW"],
      visit_objective: [
        "COLLECT_QUOTE",
        "MEET_CONTRACTOR",
        "CONVERT_STOCKING_DEALER",
        "FOLLOW_UP_LEAD",
        "PK_DELIVERY",
        "MERCHANDISING_CHECK",
        "RELATIONSHIP_MAINTENANCE",
        "OTHER",
      ],
      voice_capture_status: [
        "PENDING",
        "UPLOADED",
        "TRANSCRIBED",
        "DRAFTED",
        "REVIEWED",
        "SENT",
        "DISCARDED",
        "FAILED",
      ],
      wall_step_status: ["pending", "in_progress", "completed", "skipped"],
    },
  },
} as const

