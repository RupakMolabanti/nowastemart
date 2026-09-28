import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import {
  Card,
  EmptyState,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBanner,
} from "../components/ui";
import { formatVisitWhen } from "../lib/normalize";
import type { NormalizedStore } from "../lib/normalize";
import { colors, typography } from "../theme";
import type { CustomerEnquiry, EnquiryProductContext } from "./types";

type EnquiryScreenProps = {
  enquiryProduct: EnquiryProductContext | null;
  enquiryStores: NormalizedStore[];
  enquiryStoreId: string;
  enquirySubject: string;
  enquiryMessage: string;
  myEnquiries: CustomerEnquiry[];
  loading: boolean;
  onStoreSelect: (storeId: string) => void;
  onSubjectChange: (value: string) => void;
  onMessageChange: (value: string) => void;
  onSubmit: () => void;
  onFollowUp: (enquiryId: string, message: string) => void;
};

export function EnquiryScreen({
  enquiryProduct,
  enquiryStores,
  enquiryStoreId,
  enquirySubject,
  enquiryMessage,
  myEnquiries,
  loading,
  onStoreSelect,
  onSubjectChange,
  onMessageChange,
  onSubmit,
  onFollowUp,
}: EnquiryScreenProps) {
  const [storeQuery, setStoreQuery] = useState("");
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const selectedStore = useMemo(
    () => enquiryStores.find((s) => s.storeId === enquiryStoreId) ?? null,
    [enquiryStores, enquiryStoreId]
  );
  const storeMatches = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    if (!q) return [];
    return enquiryStores
      .filter((store) => {
        const hay = [store.name, store.city, store.addressLine1]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [enquiryStores, storeQuery]);

  return (
    <Card>
      <Text style={typography.label}>Ask</Text>
      <SectionTitle>
        {enquiryProduct ? `Ask about ${enquiryProduct.productName}` : "Send an inquiry"}
      </SectionTitle>
      {enquiryProduct ? (
        <Text style={typography.body}>
          Product details will be sent automatically. Type only your question.
        </Text>
      ) : (
        <Text style={typography.body}>
          Ask about stock, hours, or your order. Store replies show below — you can reply back here.
        </Text>
      )}
      {enquiryProduct ? (
        <View style={{ gap: 4, padding: 12, borderRadius: 10, backgroundColor: colors.primaryDim }}>
          <Text style={{ color: colors.text, fontWeight: "700" }}>{enquiryProduct.productName}</Text>
          <Text style={typography.caption}>
            {[enquiryProduct.storeName, enquiryProduct.category, enquiryProduct.barcode, enquiryProduct.sku]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
      ) : null}
      {!enquiryProduct || !enquiryProduct.storeId ? (
        <>
          <Text style={typography.label}>Store</Text>
          {enquiryStores.length === 0 ? (
            <EmptyState title="No stores" hint="No stores loaded." />
          ) : (
            <>
              <PremiumInput
                value={storeQuery}
                onChangeText={setStoreQuery}
                placeholder="Search store by name or suburb"
                autoCorrect={false}
                autoCapitalize="none"
              />
              {selectedStore ? (
                <View style={{ gap: 8 }}>
                  <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.primaryDim }}>
                    <Text style={{ color: colors.primary, fontWeight: "700" }}>{selectedStore.name}</Text>
                    {selectedStore.city ? (
                      <Text style={typography.caption}>{selectedStore.city}</Text>
                    ) : null}
                  </View>
                  <SecondaryButton
                    label="Change store"
                    compact
                    onPress={() => {
                      onStoreSelect("");
                      setStoreQuery("");
                    }}
                  />
                </View>
              ) : null}
              {!selectedStore && storeQuery.trim().length === 0 ? (
                <Text style={typography.caption}>Type to find a store, then tap it.</Text>
              ) : null}
              {!selectedStore && storeQuery.trim().length > 0 && storeMatches.length === 0 ? (
                <EmptyState title="No stores found" hint="Try another name or suburb." />
              ) : null}
              {!selectedStore
                ? storeMatches.map((store) => (
                    <SecondaryButton
                      key={store.storeId}
                      label={store.city ? `${store.name} · ${store.city}` : store.name}
                      onPress={() => {
                        onStoreSelect(store.storeId);
                        setStoreQuery("");
                      }}
                    />
                  ))
                : null}
            </>
          )}
        </>
      ) : (
        <Text style={typography.caption}>To {enquiryProduct.storeName ?? "the store"}</Text>
      )}
      {!enquiryProduct ? (
        <PremiumInput value={enquirySubject} onChangeText={onSubjectChange} placeholder="Subject" />
      ) : null}
      <PremiumInput
        value={enquiryMessage}
        onChangeText={onMessageChange}
        placeholder={enquiryProduct ? "Your question about this product…" : "Your question…"}
        multiline
      />
      <PrimaryButton label="Send inquiry" onPress={onSubmit} disabled={loading} />

      <Text style={{ ...typography.label, marginTop: 16 }}>Your inquiries</Text>
      <Text style={{ ...typography.caption, color: colors.muted, marginBottom: 8 }}>
        Updates appear automatically while you stay on this screen.
      </Text>
      {myEnquiries.length === 0 ? (
        <EmptyState title="No inquiries yet" hint="Messages you send will appear here." />
      ) : (
        myEnquiries.map((item) => {
          const canReply = item.status !== "Closed";
          const draft = followUpDrafts[item.enquiryId] ?? "";
          return (
            <View
              key={item.enquiryId}
              style={{
                gap: 6,
                marginBottom: 14,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.bgInput,
              }}
            >
              <Text style={typography.body}>
                {item.subject} · {item.storeName}
              </Text>
              <Text style={typography.caption}>
                {item.status} · {formatVisitWhen(item.createdAtUtc)}
              </Text>
              <Text style={typography.body}>{item.message}</Text>
              {item.ownerReply ? (
                <View
                  style={{
                    marginTop: 4,
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: colors.primaryDim,
                    gap: 4,
                  }}
                >
                  <Text style={{ color: colors.primary, fontWeight: "700" }}>Store reply</Text>
                  <Text style={typography.body}>{item.ownerReply}</Text>
                </View>
              ) : (
                <Text style={typography.caption}>Waiting for the store to reply…</Text>
              )}
              {canReply ? (
                <>
                  <PremiumInput
                    value={draft}
                    onChangeText={(value) =>
                      setFollowUpDrafts((prev) => ({ ...prev, [item.enquiryId]: value }))
                    }
                    placeholder={item.ownerReply ? "Reply to the store…" : "Add more detail…"}
                    multiline
                  />
                  <PrimaryButton
                    label="Send reply"
                    disabled={loading || !draft.trim()}
                    onPress={() => {
                      const text = draft.trim();
                      if (!text) return;
                      onFollowUp(item.enquiryId, text);
                      setFollowUpDrafts((prev) => {
                        const next = { ...prev };
                        delete next[item.enquiryId];
                        return next;
                      });
                    }}
                  />
                </>
              ) : (
                <StatusBanner type="info" message="This inquiry is closed." />
              )}
            </View>
          );
        })
      )}
    </Card>
  );
}
