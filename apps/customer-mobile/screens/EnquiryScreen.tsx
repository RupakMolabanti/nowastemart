import React from "react";
import { Text, View } from "react-native";
import {
  Card,
  EmptyState,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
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
}: EnquiryScreenProps) {
  return (
    <Card>
      <Text style={typography.label}>Ask</Text>
      <SectionTitle>
        {enquiryProduct ? `Ask about ${enquiryProduct.productName}` : "Message a store"}
      </SectionTitle>
      {enquiryProduct ? (
        <Text style={typography.body}>
          Product details will be sent automatically. Type only your question.
        </Text>
      ) : (
        <Text style={typography.body}>
          Ask about stock, hours, or your order. The supermarket replies in their owner dashboard — you’ll get a notification.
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
            enquiryStores.slice(0, 12).map((store) => (
              <SecondaryButton
                key={store.storeId}
                label={store.name}
                onPress={() => onStoreSelect(store.storeId)}
                active={enquiryStoreId === store.storeId}
              />
            ))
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
      <PrimaryButton label="Send enquiry" onPress={onSubmit} disabled={loading} />

      <Text style={{ ...typography.label, marginTop: 16 }}>Your enquiries</Text>
      {myEnquiries.length === 0 ? (
        <EmptyState title="No enquiries yet" hint="Messages you send will appear here." />
      ) : (
        myEnquiries.map((item) => (
          <View key={item.enquiryId} style={{ gap: 6, marginBottom: 14 }}>
            <Text style={typography.body}>
              {item.subject} · {item.storeName}
            </Text>
            <Text style={typography.caption}>
              {item.status} · {formatVisitWhen(item.createdAtUtc)}
            </Text>
            <Text style={typography.body}>{item.message}</Text>
            {item.ownerReply ? (
              <Text style={{ ...typography.body, color: colors.primary }}>Store reply: {item.ownerReply}</Text>
            ) : null}
          </View>
        ))
      )}
    </Card>
  );
}
