DROP POLICY "managers scan" ON public.stock_movements;
CREATE POLICY "managers and executives record stock" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (
    invoice_id IS NULL
    AND production_id IS NULL
    AND (
      (public.can_manage((select auth.uid())) AND kind IN ('scan_in', 'scan_out', 'adjust'))
      OR (
        public.has_role((select auth.uid()), 'executive')
        AND kind = 'adjust'
        AND note LIKE 'WH|%'
      )
    )
  );

DROP POLICY "managers undo scans" ON public.stock_movements;
CREATE POLICY "managers and executives undo stock" ON public.stock_movements FOR DELETE TO authenticated
  USING (
    kind IN ('scan_in', 'scan_out', 'adjust')
    AND (
      public.can_manage((select auth.uid()))
      OR (
        public.has_role((select auth.uid()), 'executive')
        AND kind = 'adjust'
        AND note LIKE 'WH|%'
        AND created_by = (select auth.uid())
      )
    )
  );

CREATE INDEX stock_movements_created_by_idx ON public.stock_movements (created_by);