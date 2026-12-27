/** Read-only view of the suppliers module (owned by phase 7), so products never import its internals. */
export abstract class SupplierDirectory {
  abstract exists(id: string): Promise<boolean>;
}
