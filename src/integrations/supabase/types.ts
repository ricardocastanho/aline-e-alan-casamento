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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      gift_selections: {
        Row: {
          created_at: string
          gift_id: string
          guest_id: string
          id: string
          payment_id: string | null
          payment_status: string
          price_cents_at_selection: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gift_id: string
          guest_id: string
          id?: string
          payment_id?: string | null
          payment_status?: string
          price_cents_at_selection: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          gift_id?: string
          guest_id?: string
          id?: string
          payment_id?: string | null
          payment_status?: string
          price_cents_at_selection?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_selections_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "gifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_selections_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_selections_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      gifts: {
        Row: {
          active: boolean
          description: string
          id: string
          image_url: string
          name: string
          price_cents: number
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          description: string
          id?: string
          image_url: string
          name: string
          price_cents: number
          sort_order: number
        }
        Update: {
          active?: boolean
          description?: string
          id?: string
          image_url?: string
          name?: string
          price_cents?: number
          sort_order?: number
        }
        Relationships: []
      }
      guest_gift_access: {
        Row: {
          guest_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          guest_id: string
          token_hash: string
        }
        Update: {
          guest_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_gift_access_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: true
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          confirmed: boolean
          created_at: string
          host_guest_id: string | null
          id: string
          is_companion: boolean
          name: string
          normalized_name: string
          rsvp_completed: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean
          created_at?: string
          host_guest_id?: string | null
          id?: string
          is_companion?: boolean
          name: string
          normalized_name: string
          rsvp_completed?: boolean
          updated_at?: string
        }
        Update: {
          confirmed?: boolean
          created_at?: string
          host_guest_id?: string | null
          id?: string
          is_companion?: boolean
          name?: string
          normalized_name?: string
          rsvp_completed?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_host_guest_id_fkey"
            columns: ["host_guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          checkout_url: string | null
          created_at: string
          guest_id: string
          id: string
          mercado_pago_payment_id: string | null
          mercado_pago_preference_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          checkout_url?: string | null
          created_at?: string
          guest_id: string
          id?: string
          mercado_pago_payment_id?: string | null
          mercado_pago_preference_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          checkout_url?: string | null
          created_at?: string
          guest_id?: string
          id?: string
          mercado_pago_payment_id?: string | null
          mercado_pago_preference_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_admin_attempts: {
        Row: {
          attempts: number
          key_hash: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts: number
          key_hash: string
          window_start: string
        }
        Update: {
          attempts?: number
          key_hash?: string
          window_start?: string
        }
        Relationships: []
      }
      wedding_admin_sessions: {
        Row: {
          expires_at: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          token_hash: string
        }
        Update: {
          expires_at?: string
          token_hash?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_mercado_pago_payment: {
        Args: { _mp_payment_id: string; _payment_id: string; _status: string }
        Returns: Json
      }
      finalize_gift_payment_checkout: {
        Args: {
          _checkout_url: string
          _payment_id: string
          _preference_id: string
        }
        Returns: boolean
      }
      get_rsvp: {
        Args: { _guest_name: string }
        Returns: {
          confirmed: boolean
          is_companion: boolean
          name: string
        }[]
      }
      normalize_guest_name: { Args: { _name: string }; Returns: string }
      prepare_gift_payment: {
        Args: { _guest_id: string; _token_hash: string }
        Returns: Json
      }
      replace_gift_selections: {
        Args: { _gift_ids: string[]; _guest_id: string; _token_hash: string }
        Returns: boolean
      }
      save_rsvp: {
        Args: {
          _companions: Json
          _guest_confirmed: boolean
          _guest_name: string
        }
        Returns: string
      }
      save_rsvp_with_gift_access: {
        Args: {
          _companions: Json
          _guest_confirmed: boolean
          _guest_name: string
          _token_hash: string
        }
        Returns: string
      }
      wedding_admin_dashboard: {
        Args: { _offset: number; _search: string; _status: string }
        Returns: Json
      }
      wedding_admin_take_attempt: { Args: { _key: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
