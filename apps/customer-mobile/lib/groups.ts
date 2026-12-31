import { Platform } from "react-native";
import { num, pick, str } from "./normalize";

export type GroupSummary = {
  groupId: string;
  name: string;
  hostFirstName: string;
  memberCount: number;
  openOrderCount: number;
  isHost: boolean;
  isClosed: boolean;
};

export type GroupMember = { userId: string; firstName: string; isHost: boolean };

export type GroupOrderLine = {
  itemId: string;
  productId: string;
  productName: string;
  unitPrice: number;
  discountedUnitPrice?: number;
  quantity: number;
  addedByUserId: string;
  addedByFirstName: string;
  canEdit: boolean;
};

export type GroupStoreOrder = {
  groupOrderId: string;
  storeId: string;
  storeName: string;
  status: string;
  backupPayerUserId?: string;
  backupPayerFirstName?: string;
  canPay: boolean;
  canChoosePayer: boolean;
  subtotal: number;
  items: GroupOrderLine[];
};

export type GroupDetail = {
  groupId: string;
  name: string;
  hostFirstName: string;
  isHost: boolean;
  isClosed: boolean;
  inviteEnabled: boolean;
  inviteToken?: string;
  members: GroupMember[];
  openOrders: GroupStoreOrder[];
  pastOrders: GroupStoreOrder[];
  addedNotice?: string;
};

export type GroupInvitePreview = {
  groupName: string;
  hostFirstName: string;
  memberCount: number;
  canJoin: boolean;
  blockReason?: string;
};

function list(raw: unknown, ...keys: string[]): unknown[] {
  const value = pick<unknown[]>(raw, ...keys);
  return Array.isArray(value) ? value : [];
}

export function normalizeGroupSummary(raw: unknown): GroupSummary {
  return {
    groupId: str(raw, "groupId", "GroupId"),
    name: str(raw, "name", "Name"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    memberCount: num(raw, "memberCount", "MemberCount"),
    openOrderCount: num(raw, "openOrderCount", "OpenOrderCount"),
    isHost: pick(raw, "isHost", "IsHost") === true,
    isClosed: pick(raw, "isClosed", "IsClosed") === true,
  };
}

function normalizeLine(raw: unknown): GroupOrderLine {
  const discounted = num(raw, "discountedUnitPrice", "DiscountedUnitPrice");
  return {
    itemId: str(raw, "itemId", "ItemId"),
    productId: str(raw, "productId", "ProductId"),
    productName: str(raw, "productName", "ProductName"),
    unitPrice: num(raw, "unitPrice", "UnitPrice"),
    discountedUnitPrice: discounted > 0 ? discounted : undefined,
    quantity: num(raw, "quantity", "Quantity"),
    addedByUserId: str(raw, "addedByUserId", "AddedByUserId"),
    addedByFirstName: str(raw, "addedByFirstName", "AddedByFirstName"),
    canEdit: pick(raw, "canEdit", "CanEdit") === true,
  };
}

function normalizeStoreOrder(raw: unknown): GroupStoreOrder {
  return {
    groupOrderId: str(raw, "groupOrderId", "GroupOrderId"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    status: str(raw, "status", "Status"),
    backupPayerUserId: str(raw, "backupPayerUserId", "BackupPayerUserId") || undefined,
    backupPayerFirstName: str(raw, "backupPayerFirstName", "BackupPayerFirstName") || undefined,
    canPay: pick(raw, "canPay", "CanPay") === true,
    canChoosePayer: pick(raw, "canChoosePayer", "CanChoosePayer") === true,
    subtotal: num(raw, "subtotal", "Subtotal"),
    items: list(raw, "items", "Items").map(normalizeLine),
  };
}

export function normalizeGroupDetail(raw: unknown): GroupDetail {
  return {
    groupId: str(raw, "groupId", "GroupId"),
    name: str(raw, "name", "Name"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    isHost: pick(raw, "isHost", "IsHost") === true,
    isClosed: pick(raw, "isClosed", "IsClosed") === true,
    inviteEnabled: pick(raw, "inviteEnabled", "InviteEnabled") !== false,
    inviteToken: str(raw, "inviteToken", "InviteToken") || undefined,
    members: list(raw, "members", "Members").map((m) => ({
      userId: str(m, "userId", "UserId"),
      firstName: str(m, "firstName", "FirstName"),
      isHost: pick(m, "isHost", "IsHost") === true,
    })),
    openOrders: list(raw, "openOrders", "OpenOrders").map(normalizeStoreOrder),
    pastOrders: list(raw, "pastOrders", "PastOrders").map(normalizeStoreOrder),
    addedNotice: str(raw, "addedNotice", "AddedNotice") || undefined,
  };
}

export function normalizeInvitePreview(raw: unknown): GroupInvitePreview {
  return {
    groupName: str(raw, "groupName", "GroupName"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    memberCount: num(raw, "memberCount", "MemberCount"),
    canJoin: pick(raw, "canJoin", "CanJoin") === true,
    blockReason: str(raw, "blockReason", "BlockReason") || undefined,
  };
}

export function groupInviteLink(token: string): string {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "www.nowastemart.com" || host === "nowastemart.com") {
      return `https://www.nowastemart.com/app/join/${token}`;
    }
    return `${window.location.origin}/join/${token}`;
  }
  return `https://www.nowastemart.com/app/join/${token}`;
}

export function nativeGroupJoinUrl(token: string): string {
  return `nowastemart://join/${token}`;
}

export function pathWithoutJoinToken(pathname: string): string {
  const cleaned = pathname.replace(/\/join\/[A-Za-z0-9]+\/?$/, "");
  return cleaned || "/";
}

export function joinTokenFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const hashJoin = url.match(/#\/join\/([A-Za-z0-9]+)/);
  if (hashJoin?.[1]) return hashJoin[1];
  const queryJoin = url.match(/[?&]join=([A-Za-z0-9]+)/);
  if (queryJoin?.[1]) return queryJoin[1];
  const pathJoin = url.match(/\/join\/([A-Za-z0-9]+)/);
  return pathJoin?.[1] ?? null;
}

function decodeJwtPayload(token: string | null | undefined): Record<string, unknown> | null {
  if (!token) return null;
  const payload = token.split(".")[1];
  if (!payload || typeof globalThis.atob !== "function") return null;
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(globalThis.atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function userIdFromAccessToken(token: string | null | undefined): string | null {
  const json = decodeJwtPayload(token);
  if (!json) return null;
  const id =
    json.sub ??
    json.nameid ??
    json["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

export function accessTokenExpiresAtMs(token: string | null | undefined): number | null {
  const json = decodeJwtPayload(token);
  const exp = json?.exp;
  return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : null;
}

export function groupProductQtyForUser(group: GroupDetail | null, productId: string, userId: string | null): number {
  if (!group || !productId) return 0;
  const key = productId.trim().toLowerCase();
  let quantity = 0;
  for (const order of group.openOrders) {
    for (const item of order.items) {
      if (item.productId.trim().toLowerCase() !== key) continue;
      if (userId && item.addedByUserId !== userId) continue;
      quantity += item.quantity;
    }
  }
  return quantity;
}

export function othersWhoAddedProduct(
  group: GroupDetail | null,
  productId: string,
  userId: string | null
): { firstName: string; quantity: number }[] {
  if (!group || !productId) return [];
  const key = productId.trim().toLowerCase();
  const byName = new Map<string, number>();
  for (const order of group.openOrders) {
    for (const item of order.items) {
      if (item.productId.trim().toLowerCase() !== key) continue;
      if (userId && item.addedByUserId === userId) continue;
      const name = item.addedByFirstName.trim() || "Someone";
      byName.set(name, (byName.get(name) ?? 0) + item.quantity);
    }
  }
  return [...byName.entries()].map(([firstName, quantity]) => ({ firstName, quantity }));
}

export function myGroupItem(
  group: GroupDetail | null,
  productId: string,
  userId: string | null
): GroupOrderLine | null {
  if (!group || !productId) return null;
  const key = productId.trim().toLowerCase();
  for (const order of group.openOrders) {
    for (const item of order.items) {
      if (item.productId.trim().toLowerCase() !== key) continue;
      if (userId && item.addedByUserId !== userId) continue;
      if (!userId && !item.canEdit) continue;
      return item;
    }
  }
  return null;
}
