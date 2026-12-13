export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      poster_board_status_history: {
        Row: {
          board_id: string;
          created_at: string;
          id: string;
          new_status: Database["public"]["Enums"]["poster_board_status"];
          note: string | null;
          previous_status:
            | Database["public"]["Enums"]["poster_board_status"]
            | null;
          user_id: string;
        };
        Insert: {
          board_id: string;
          created_at?: string;
          id?: string;
          new_status: Database["public"]["Enums"]["poster_board_status"];
          note?: string | null;
          previous_status?:
            | Database["public"]["Enums"]["poster_board_status"]
            | null;
          user_id: string;
        };
        Update: {
          board_id?: string;
          created_at?: string;
          id?: string;
          new_status?: Database["public"]["Enums"]["poster_board_status"];
          note?: string | null;
          previous_status?:
            | Database["public"]["Enums"]["poster_board_status"]
            | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poster_board_status_history_board_id_fkey";
            columns: ["board_id"];
            isOneToOne: false;
            referencedRelation: "poster_board_latest_editors";
            referencedColumns: ["board_id"];
          },
          {
            foreignKeyName: "poster_board_status_history_board_id_fkey";
            columns: ["board_id"];
            isOneToOne: false;
            referencedRelation: "poster_boards";
            referencedColumns: ["id"];
          },
        ];
      };
      poster_boards: {
        Row: {
          address: string | null;
          archived: boolean | null;
          city: string;
          created_at: string;
          district: string | null;
          election_term: string;
          file_name: string | null;
          id: string;
          lat: number | null;
          long: number | null;
          name: string | null;
          number: string | null;
          prefecture: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number: number | null;
          status: Database["public"]["Enums"]["poster_board_status"];
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          archived?: boolean | null;
          city: string;
          created_at?: string;
          district?: string | null;
          election_term: string;
          file_name?: string | null;
          id?: string;
          lat?: number | null;
          long?: number | null;
          name?: string | null;
          number?: string | null;
          prefecture: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number?: number | null;
          status?: Database["public"]["Enums"]["poster_board_status"];
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          archived?: boolean | null;
          city?: string;
          created_at?: string;
          district?: string | null;
          election_term?: string;
          file_name?: string | null;
          id?: string;
          lat?: number | null;
          long?: number | null;
          name?: string | null;
          number?: string | null;
          prefecture?: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number?: number | null;
          status?: Database["public"]["Enums"]["poster_board_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      poster_district_groups: {
        Row: {
          created_at: string;
          district: string;
          district_order: number;
          group_name: string;
          group_order: number;
        };
        Insert: {
          created_at?: string;
          district: string;
          district_order?: number;
          group_name: string;
          group_order?: number;
        };
        Update: {
          created_at?: string;
          district?: string;
          district_order?: number;
          group_name?: string;
          group_order?: number;
        };
        Relationships: [];
      };
      posting_events: {
        Row: {
          created_at: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          slug: string;
          title: string;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          slug: string;
          title: string;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          slug?: string;
          title?: string;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      posting_shapes: {
        Row: {
          address: string | null;
          area_m2: number | null;
          city: string | null;
          coordinates: Json;
          created_at: string | null;
          event_id: string;
          id: string;
          lat: number | null;
          lng: number | null;
          memo: string | null;
          postcode: string | null;
          posting_count: number | null;
          prefecture: string | null;
          properties: Json | null;
          status: Database["public"]["Enums"]["posting_shape_status"];
          type: string;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          address?: string | null;
          area_m2?: number | null;
          city?: string | null;
          coordinates: Json;
          created_at?: string | null;
          event_id: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          memo?: string | null;
          postcode?: string | null;
          posting_count?: number | null;
          prefecture?: string | null;
          properties?: Json | null;
          status?: Database["public"]["Enums"]["posting_shape_status"];
          type: string;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          address?: string | null;
          area_m2?: number | null;
          city?: string | null;
          coordinates?: Json;
          created_at?: string | null;
          event_id?: string;
          id?: string;
          lat?: number | null;
          lng?: number | null;
          memo?: string | null;
          postcode?: string | null;
          posting_count?: number | null;
          prefecture?: string | null;
          properties?: Json | null;
          status?: Database["public"]["Enums"]["posting_shape_status"];
          type?: string;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "posting_shapes_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "posting_events";
            referencedColumns: ["id"];
          },
        ];
      };
      public_user_profiles: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          completed_color: string | null;
          features: string[] | null;
          id: boolean;
          region_bbox: Json | null;
          region_geojson: Json | null;
          region_name: string | null;
          site_description: string | null;
          site_name: string | null;
          subtitle: string | null;
          target_districts: string[] | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          completed_color?: string | null;
          features?: string[] | null;
          id?: boolean;
          region_bbox?: Json | null;
          region_geojson?: Json | null;
          region_name?: string | null;
          site_description?: string | null;
          site_name?: string | null;
          subtitle?: string | null;
          target_districts?: string[] | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          completed_color?: string | null;
          features?: string[] | null;
          id?: boolean;
          region_bbox?: Json | null;
          region_geojson?: Json | null;
          region_name?: string | null;
          site_description?: string | null;
          site_name?: string | null;
          subtitle?: string | null;
          target_districts?: string[] | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      staging_poster_boards: {
        Row: {
          address: string | null;
          city: string;
          created_at: string;
          district: string | null;
          election_term: string | null;
          file_name: string | null;
          id: string | null;
          lat: number | null;
          long: number | null;
          name: string | null;
          number: string | null;
          prefecture: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number: number | null;
          status: Database["public"]["Enums"]["poster_board_status"];
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          city: string;
          created_at?: string;
          district?: string | null;
          election_term?: string | null;
          file_name?: string | null;
          id?: string | null;
          lat?: number | null;
          long?: number | null;
          name?: string | null;
          number?: string | null;
          prefecture: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number?: number | null;
          status?: Database["public"]["Enums"]["poster_board_status"];
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string;
          created_at?: string;
          district?: string | null;
          election_term?: string | null;
          file_name?: string | null;
          id?: string | null;
          lat?: number | null;
          long?: number | null;
          name?: string | null;
          number?: string | null;
          prefecture?: Database["public"]["Enums"]["poster_prefecture_enum"];
          row_number?: number | null;
          status?: Database["public"]["Enums"]["poster_board_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      poster_board_latest_editors: {
        Row: {
          archived: boolean | null;
          board_id: string | null;
          district: string | null;
          last_edited_at: string | null;
          last_editor_id: string | null;
          lat: number | null;
          long: number | null;
          new_status: Database["public"]["Enums"]["poster_board_status"] | null;
          prefecture:
            | Database["public"]["Enums"]["poster_prefecture_enum"]
            | null;
          previous_status:
            | Database["public"]["Enums"]["poster_board_status"]
            | null;
          status: Database["public"]["Enums"]["poster_board_status"] | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_archived_poster_board_stats: {
        Args: { p_election_term: string };
        Returns: {
          count: number;
          prefecture: string;
          status: Database["public"]["Enums"]["poster_board_status"];
        }[];
      };
      get_poster_board_stats: {
        Args: never;
        Returns: {
          count: number;
          prefecture: string;
          status: Database["public"]["Enums"]["poster_board_status"];
        }[];
      };
      get_poster_board_stats_optimized: {
        Args: {
          target_prefecture: Database["public"]["Enums"]["poster_prefecture_enum"];
        };
        Returns: {
          status_counts: Json;
          total_count: number;
        }[];
      };
    };
    Enums: {
      poster_board_status:
        | "not_yet"
        | "not_yet_dangerous"
        | "reserved"
        | "done"
        | "error_wrong_place"
        | "error_damaged"
        | "error_wrong_poster"
        | "other";
      poster_prefecture_enum:
        | "北海道"
        | "青森県"
        | "岩手県"
        | "宮城県"
        | "秋田県"
        | "山形県"
        | "福島県"
        | "茨城県"
        | "栃木県"
        | "群馬県"
        | "埼玉県"
        | "千葉県"
        | "東京都"
        | "神奈川県"
        | "新潟県"
        | "富山県"
        | "石川県"
        | "福井県"
        | "山梨県"
        | "長野県"
        | "岐阜県"
        | "静岡県"
        | "愛知県"
        | "三重県"
        | "滋賀県"
        | "京都府"
        | "大阪府"
        | "兵庫県"
        | "奈良県"
        | "和歌山県"
        | "鳥取県"
        | "島根県"
        | "岡山県"
        | "広島県"
        | "山口県"
        | "徳島県"
        | "香川県"
        | "愛媛県"
        | "高知県"
        | "福岡県"
        | "佐賀県"
        | "長崎県"
        | "熊本県"
        | "大分県"
        | "宮崎県"
        | "鹿児島県"
        | "沖縄県";
      posting_shape_status: "planned" | "completed" | "unavailable" | "other";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      poster_board_status: [
        "not_yet",
        "not_yet_dangerous",
        "reserved",
        "done",
        "error_wrong_place",
        "error_damaged",
        "error_wrong_poster",
        "other",
      ],
      poster_prefecture_enum: [
        "北海道",
        "青森県",
        "岩手県",
        "宮城県",
        "秋田県",
        "山形県",
        "福島県",
        "茨城県",
        "栃木県",
        "群馬県",
        "埼玉県",
        "千葉県",
        "東京都",
        "神奈川県",
        "新潟県",
        "富山県",
        "石川県",
        "福井県",
        "山梨県",
        "長野県",
        "岐阜県",
        "静岡県",
        "愛知県",
        "三重県",
        "滋賀県",
        "京都府",
        "大阪府",
        "兵庫県",
        "奈良県",
        "和歌山県",
        "鳥取県",
        "島根県",
        "岡山県",
        "広島県",
        "山口県",
        "徳島県",
        "香川県",
        "愛媛県",
        "高知県",
        "福岡県",
        "佐賀県",
        "長崎県",
        "熊本県",
        "大分県",
        "宮崎県",
        "鹿児島県",
        "沖縄県",
      ],
      posting_shape_status: ["planned", "completed", "unavailable", "other"],
    },
  },
} as const;
