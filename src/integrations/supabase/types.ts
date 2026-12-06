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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      company_settings: {
        Row: {
          address: string | null
          bank_details: string | null
          email: string | null
          gst_prefix: string
          gstin: string | null
          id: number
          name: string
          non_gst_prefix: string
          phone: string | null
          state: string | null
          terms: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_details?: string | null
          email?: string | null
          gst_prefix?: string
          gstin?: string | null
          id?: number
          name?: string
          non_gst_prefix?: string
          phone?: string | null
          state?: string | null
          terms?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          bank_details?: string | null
          email?: string | null
          gst_prefix?: string
          gstin?: string | null
          id?: number
          name?: string
          non_gst_prefix?: string
          phone?: string | null
          state?: string | null
          terms?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          contact: string | null
          created_at: string
          email: string | null
          gstin: string | null
          id: number
          location: string | null
          name: string
          state: string | null
          status: boolean
          v_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: number
          location?: string | null
          name: string
          state?: string | null
          status?: boolean
          v_code?: string | null
        }
        Update: {
          address?: string | null
          contact?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: number
          location?: string | null
          name?: string
          state?: string | null
          status?: boolean
          v_code?: string | null
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          id: number
          name: string
          status: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          name: string
          status?: boolean
        }
        Update: {
          created_at?: string
          id?: number
          name?: string
          status?: boolean
        }
        Relationships: []
      }
      invoice_counters: {
        Row: {
          fy: string
          invoice_type: string
          last_no: number
        }
        ComputedFields: never
        Insert: {
          fy: string
          invoice_type: string
          last_no?: number
        }
        Update: {
          fy?: string
          invoice_type?: string
          last_no?: number
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          amount: number
          barcode: string | null
          cgst: number
          description: string
          discount: number
          discount_pct: number
          gross: number
          gst_rate: number
          hsn_code: string | null
          id: number
          igst: number
          invoice_id: number
          line_no: number
          product_id: number | null
          qty: number
          rate: number
          sgst: number
          taxable: number
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          barcode?: string | null
          cgst?: number
          description: string
          discount?: number
          discount_pct?: number
          gross?: number
          gst_rate?: number
          hsn_code?: string | null
          id?: never
          igst?: number
          invoice_id: number
          line_no?: number
          product_id?: number | null
          qty: number
          rate?: number
          sgst?: number
          taxable?: number
          unit?: string | null
        }
        Update: {
          amount?: number
          barcode?: string | null
          cgst?: number
          description?: string
          discount?: number
          discount_pct?: number
          gross?: number
          gst_rate?: number
          hsn_code?: string | null
          id?: never
          igst?: number
          invoice_id?: number
          line_no?: number
          product_id?: number | null
          qty?: number
          rate?: number
          sgst?: number
          taxable?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "invoice_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          cgst_total: number
          created_at: string
          created_by: string | null
          customer_id: number | null
          discount_total: number
          grand_total: number
          id: number
          igst_total: number
          invoice_date: string
          invoice_no: string
          invoice_type: string
          notes: string | null
          party_address: string | null
          party_contact: string | null
          party_email: string | null
          party_gstin: string | null
          party_name: string
          party_state: string | null
          place_of_supply: string | null
          reduce_stock: boolean
          round_off: number
          sgst_total: number
          shipping_address: string | null
          subtotal: number
          tax_mode: string
          taxable_total: number
        }
        ComputedFields: never
        Insert: {
          cgst_total?: number
          created_at?: string
          created_by?: string | null
          customer_id?: number | null
          discount_total?: number
          grand_total?: number
          id?: never
          igst_total?: number
          invoice_date?: string
          invoice_no: string
          invoice_type: string
          notes?: string | null
          party_address?: string | null
          party_contact?: string | null
          party_email?: string | null
          party_gstin?: string | null
          party_name: string
          party_state?: string | null
          place_of_supply?: string | null
          reduce_stock?: boolean
          round_off?: number
          sgst_total?: number
          shipping_address?: string | null
          subtotal?: number
          tax_mode?: string
          taxable_total?: number
        }
        Update: {
          cgst_total?: number
          created_at?: string
          created_by?: string | null
          customer_id?: number | null
          discount_total?: number
          grand_total?: number
          id?: never
          igst_total?: number
          invoice_date?: string
          invoice_no?: string
          invoice_type?: string
          notes?: string | null
          party_address?: string | null
          party_contact?: string | null
          party_email?: string | null
          party_gstin?: string | null
          party_name?: string
          party_state?: string | null
          place_of_supply?: string | null
          reduce_stock?: boolean
          round_off?: number
          sgst_total?: number
          shipping_address?: string | null
          subtotal?: number
          tax_mode?: string
          taxable_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      production_materials: {
        Row: {
          created_at: string
          id: number
          loss_price: number | null
          loss_qty: number | null
          product_id: number
          production_id: number
          purchase_id: number
          return_price: number | null
          return_qty: number | null
          supplier_id: number
          used_price: number | null
          used_qty: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          loss_price?: number | null
          loss_qty?: number | null
          product_id: number
          production_id: number
          purchase_id: number
          return_price?: number | null
          return_qty?: number | null
          supplier_id: number
          used_price?: number | null
          used_qty: number
        }
        Update: {
          created_at?: string
          id?: number
          loss_price?: number | null
          loss_qty?: number | null
          product_id?: number
          production_id?: number
          purchase_id?: number
          return_price?: number | null
          return_qty?: number | null
          supplier_id?: number
          used_price?: number | null
          used_qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "production_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "production_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_materials_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_stock"
            referencedColumns: ["production_id"]
          },
          {
            foreignKeyName: "production_materials_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_materials_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchase_stock"
            referencedColumns: ["purchase_id"]
          },
          {
            foreignKeyName: "production_materials_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_materials_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      production_subproducts: {
        Row: {
          barcode: string | null
          created_at: string
          id: number
          name: string
          product_id: number
          production_id: number
          qty: number
          unit: string | null
          weight: number
          weight_unit: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          created_at?: string
          id?: never
          name: string
          product_id: number
          production_id: number
          qty: number
          unit?: string | null
          weight?: number
          weight_unit?: string
        }
        Update: {
          barcode?: string | null
          created_at?: string
          id?: never
          name?: string
          product_id?: number
          production_id?: number
          qty?: number
          unit?: string | null
          weight?: number
          weight_unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_subproducts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "production_subproducts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_subproducts_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_stock"
            referencedColumns: ["production_id"]
          },
          {
            foreignKeyName: "production_subproducts_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
        ]
      }
      productions: {
        Row: {
          batch_no: string | null
          created_at: string
          customer_id: number | null
          description: string | null
          id: number
          manufactured_on: string | null
          operator_name: string | null
          product_id: number
          qty: number
          status: boolean
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          created_at?: string
          customer_id?: number | null
          description?: string | null
          id?: number
          manufactured_on?: string | null
          operator_name?: string | null
          product_id: number
          qty: number
          status?: boolean
          unit?: string | null
        }
        Update: {
          batch_no?: string | null
          created_at?: string
          customer_id?: number | null
          description?: string | null
          id?: number
          manufactured_on?: string | null
          operator_name?: string | null
          product_id?: number
          qty?: number
          status?: boolean
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "productions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "productions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          created_at: string
          description: string | null
          gst_rate: number
          hsn_code: string | null
          id: number
          name: string
          price: number
          qty: number
          status: boolean
          type: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          created_at?: string
          description?: string | null
          gst_rate?: number
          hsn_code?: string | null
          id?: number
          name: string
          price?: number
          qty?: number
          status?: boolean
          type: string
          unit?: string | null
        }
        Update: {
          barcode?: string | null
          created_at?: string
          description?: string | null
          gst_rate?: number
          hsn_code?: string | null
          id?: number
          name?: string
          price?: number
          qty?: number
          status?: boolean
          type?: string
          unit?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department_id: number | null
          email: string | null
          id: string
          legacy_id: number | null
          mobile: string | null
          name: string | null
          status: boolean
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department_id?: number | null
          email?: string | null
          id: string
          legacy_id?: number | null
          mobile?: string | null
          name?: string | null
          status?: boolean
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department_id?: number | null
          email?: string | null
          id?: string
          legacy_id?: number | null
          mobile?: string | null
          name?: string | null
          status?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_returns: {
        Row: {
          batch_no: string | null
          created_at: string
          description: string | null
          id: number
          invoice_no: string | null
          price: number
          product_id: number
          purchase_id: number
          return_qty: number
          supplier_id: number
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          created_at?: string
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id: number
          purchase_id: number
          return_qty: number
          supplier_id: number
          unit?: string | null
          updated_at?: string
        }
        Update: {
          batch_no?: string | null
          created_at?: string
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id?: number
          purchase_id?: number
          return_qty?: number
          supplier_id?: number
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "purchase_returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_returns_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchase_stock"
            referencedColumns: ["purchase_id"]
          },
          {
            foreignKeyName: "purchase_returns_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_returns_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          batch_no: string | null
          created_at: string
          description: string | null
          expiry_date: string | null
          id: number
          invoice_no: string | null
          price: number
          product_id: number
          purchase_date: string | null
          purchase_order: string | null
          qty: number
          status: boolean
          supplier_id: number
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          batch_no?: string | null
          created_at?: string
          description?: string | null
          expiry_date?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id: number
          purchase_date?: string | null
          purchase_order?: string | null
          qty: number
          status?: boolean
          supplier_id: number
          unit?: string | null
        }
        Update: {
          batch_no?: string | null
          created_at?: string
          description?: string | null
          expiry_date?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id?: number
          purchase_date?: string | null
          purchase_order?: string | null
          qty?: number
          status?: boolean
          supplier_id?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "purchases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          created_at: string
          customer_id: number
          description: string | null
          id: number
          invoice_no: string | null
          price: number
          product_id: number
          production_id: number
          qty: number
          sale_date: string | null
          sales_name: string | null
          status: boolean
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: number
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id: number
          production_id: number
          qty: number
          sale_date?: string | null
          sales_name?: string | null
          status?: boolean
          unit?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: number
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id?: number
          production_id?: number
          qty?: number
          sale_date?: string | null
          sales_name?: string | null
          status?: boolean
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "sales_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_stock"
            referencedColumns: ["production_id"]
          },
          {
            foreignKeyName: "sales_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_returns: {
        Row: {
          created_at: string
          customer_id: number
          description: string | null
          id: number
          invoice_no: string | null
          price: number
          product_id: number
          production_id: number
          return_qty: number
          sale_id: number
          sales_name: string | null
          status: boolean
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: number
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id: number
          production_id: number
          return_qty: number
          sale_id: number
          sales_name?: string | null
          status?: boolean
          unit?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: number
          description?: string | null
          id?: number
          invoice_no?: string | null
          price?: number
          product_id?: number
          production_id?: number
          return_qty?: number
          sale_id?: number
          sales_name?: string | null
          status?: boolean
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_returns_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "sales_returns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_returns_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_stock"
            referencedColumns: ["production_id"]
          },
          {
            foreignKeyName: "sales_returns_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_returns_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          invoice_id: number | null
          kind: string
          note: string | null
          product_id: number
          production_id: number | null
          qty_change: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: never
          invoice_id?: number | null
          kind: string
          note?: string | null
          product_id: number
          production_id?: number | null
          qty_change: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: never
          invoice_id?: number | null
          kind?: string
          note?: string | null
          product_id?: number
          production_id?: number | null
          qty_change?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_stock"
            referencedColumns: ["production_id"]
          },
          {
            foreignKeyName: "stock_movements_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact: string | null
          created_at: string
          gstin: string | null
          id: number
          location: string | null
          name: string
          status: boolean
          vendor_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact?: string | null
          created_at?: string
          gstin?: string | null
          id?: number
          location?: string | null
          name: string
          status?: boolean
          vendor_code?: string | null
        }
        Update: {
          address?: string | null
          contact?: string | null
          created_at?: string
          gstin?: string | null
          id?: number
          location?: string | null
          name?: string
          status?: boolean
          vendor_code?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      product_stock: {
        Row: {
          current_qty: number | null
          product_id: number | null
        }
        ComputedFields: never
        Insert: {
          current_qty?: never
          product_id?: number | null
        }
        Update: {
          current_qty?: never
          product_id?: number | null
        }
        Relationships: []
      }
      production_stock: {
        Row: {
          available_qty: number | null
          batch_no: string | null
          customer_id: number | null
          manufactured_on: string | null
          produced_qty: number | null
          product_id: number | null
          production_id: number | null
          returned_qty: number | null
          sold_qty: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          available_qty?: never
          batch_no?: string | null
          customer_id?: number | null
          manufactured_on?: string | null
          produced_qty?: number | null
          product_id?: number | null
          production_id?: number | null
          returned_qty?: never
          sold_qty?: never
          unit?: string | null
        }
        Update: {
          available_qty?: never
          batch_no?: string | null
          customer_id?: number | null
          manufactured_on?: string | null
          produced_qty?: number | null
          product_id?: number | null
          production_id?: number | null
          returned_qty?: never
          sold_qty?: never
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "productions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "productions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_stock: {
        Row: {
          available_qty: number | null
          batch_no: string | null
          expiry_date: string | null
          invoice_no: string | null
          price: number | null
          product_id: number | null
          purchase_date: string | null
          purchase_id: number | null
          purchased_qty: number | null
          returned_qty: number | null
          supplier_id: number | null
          unit: string | null
          used_qty: number | null
        }
        ComputedFields: never
        Insert: {
          available_qty?: never
          batch_no?: string | null
          expiry_date?: string | null
          invoice_no?: string | null
          price?: number | null
          product_id?: number | null
          purchase_date?: string | null
          purchase_id?: number | null
          purchased_qty?: number | null
          returned_qty?: never
          supplier_id?: number | null
          unit?: string | null
          used_qty?: never
        }
        Update: {
          available_qty?: never
          batch_no?: string | null
          expiry_date?: string | null
          invoice_no?: string | null
          price?: number | null
          product_id?: number | null
          purchase_date?: string | null
          purchase_id?: number | null
          purchased_qty?: number | null
          returned_qty?: never
          supplier_id?: number | null
          unit?: string | null
          used_qty?: never
        }
        Relationships: [
          {
            foreignKeyName: "purchases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_stock"
            referencedColumns: ["product_id"]
          },
          {
            foreignKeyName: "purchases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      can_manage: { Args: { _user_id: string }; Returns: boolean }
      create_invoice: { Args: { inv: Json; items: Json }; Returns: number }
      create_production: { Args: { materials: Json; p: Json }; Returns: number }
      find_product_by_barcode: {
        Args: { _code: string }
        Returns: {
          barcode: string
          current_qty: number
          gst_rate: number
          hsn_code: string
          id: number
          name: string
          price: number
          type: string
          unit: string
        }[]
      }
      has_any_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      update_production: { Args: { materials: Json; p: Json }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "store_manager" | "user" | "executive"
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
    Enums: {
      app_role: ["admin", "store_manager", "user", "executive"],
    },
  },
} as const
