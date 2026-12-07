begin;
-- Unauthenticated clients do not need table grants. Signed-in access
-- stays subject to the existing role-specific row-level policies.
revoke all on table
  public.app_users,
  public.article_catalog,
  public.supplier_catalog,
  public.article_lines,
  public.container_suppliers,
  public.containers
from anon;
commit;
