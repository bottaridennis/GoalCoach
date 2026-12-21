// Generato con Supabase generate_typescript_types (progetto goalcoach). Non modificare a mano.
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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      criteria: {
        Row: {
          group_name: string
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_name?: string
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          group_name?: string
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      evaluations: {
        Row: {
          data: NonNullable<Json>
          date: string
          id: string
          player_id: string
          test_id: string
          trials: number[] | null
          updated_at: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          date: string
          id?: string
          player_id: string
          test_id: string
          trials?: number[] | null
          updated_at?: string
          user_id?: string
          value: number
        }
        Update: {
          data?: NonNullable<Json>
          date?: string
          id?: string
          player_id?: string
          test_id?: string
          trials?: number[] | null
          updated_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "evaluations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      injuries: {
        Row: {
          data: NonNullable<Json>
          date: string
          id: string
          player_id: string
          return_date: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          date: string
          id?: string
          player_id: string
          return_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          data?: NonNullable<Json>
          date?: string
          id?: string
          player_id?: string
          return_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "injuries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          data: NonNullable<Json>
          first_name: string
          id: string
          last_name: string
          number: string | null
          photo: string | null
          roles: string[]
          team_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          first_name: string
          id?: string
          last_name: string
          number?: string | null
          photo?: string | null
          roles?: string[]
          team_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          data?: NonNullable<Json>
          first_name?: string
          id?: string
          last_name?: string
          number?: string | null
          photo?: string | null
          roles?: string[]
          team_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      ratings: {
        Row: {
          date: string
          id: string
          notes: string | null
          player_id: string
          scores: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          id?: string
          notes?: string | null
          player_id: string
          scores?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          date?: string
          id?: string
          notes?: string | null
          player_id?: string
          scores?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ratings_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          fields: NonNullable<Json>
          roles: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fields?: NonNullable<Json>
          roles?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          fields?: NonNullable<Json>
          roles?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          category: string | null
          id: string
          name: string
          position: number
          season: string | null
          staff: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          id?: string
          name: string
          position?: number
          season?: string | null
          staff?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string | null
          id?: string
          name?: string
          position?: number
          season?: string | null
          staff?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tests: {
        Row: {
          aggregate: string
          better: string
          category: string | null
          decimals: number
          description: string | null
          id: string
          name: string
          position: number
          targets: NonNullable<Json>
          trials: number
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aggregate?: string
          better?: string
          category?: string | null
          decimals?: number
          description?: string | null
          id?: string
          name: string
          position?: number
          targets?: NonNullable<Json>
          trials?: number
          unit: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          aggregate?: string
          better?: string
          category?: string | null
          decimals?: number
          description?: string | null
          id?: string
          name?: string
          position?: number
          targets?: NonNullable<Json>
          trials?: number
          unit?: string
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
      [_ in never]: never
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
