import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import {
  ButtonRow,
  Card,
  CartItemRow,
  CartSummary,
  EmptyState,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBanner,
} from "../components/ui";
import { DateField, TimeField } from "../components/DateTimeFields";
import { confirmAction } from "../lib/confirm";
import { formatAud, formatFixed } from "../lib/currency";
import {
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  formatDeliveryAddress,
  type FulfillmentOption,
  type NormalizedAddress,
  type NormalizedCartItem,
} from "../lib/normalize";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { DELIVERY_PREFERENCE_OPTIONS } from "../lib/deliveryPrefs";
import { pickupOutsideStoreHours, type StoreHoursDay } from "../lib/storeHours";
import { colors, spacing, typography } from "../theme";

type CartScreenProps = {
  cart: { storeName: string; items: NormalizedCartItem[]; subtotal: number } | null;
  fulfillmentOptions: FulfillmentOption[];
  fulfillmentType: number;
  paymentMethod: number;
  pickupDate: string;
  pickupTime: string;
  pickupNotes: string;
  storeTodayHours?: string | null;
  storeWeeklyHours?: StoreHoursDay[];
  allowBrandSubstitution: boolean;
  savedAddresses: NormalizedAddress[];
  selectedAddressId: string | null;
  showAddressForm: boolean;
  editingAddressId: string | null;
  addressLabel: string;
  deliveryLine1: string;
  deliveryLine2: string;
  deliveryCity: string;
  deliveryPostal: string;
  deliveryPhone: string;
  deliveryLat: number | null;
  deliveryLng: number | null;
  locatingDelivery: boolean;
  saveAddressAsDefault: boolean;
  deliveryDescription: string | null;
  deliveryPreference: number;
  deliveryPreferenceNote: string;
  walletBalance: number;
  useWalletCredit: boolean;
  loading: boolean;
  fulfillmentLoadError?: string | null;
  onRetryFulfillment?: () => void;
  onFulfillmentChange: (type: number, paymentMethod: number) => void;
  onPickupDateChange: (value: string) => void;
  onPickupTimeChange: (value: string) => void;
  onPickupNotesChange: (value: string) => void;
  onToggleBrandSubstitution: () => void;
  onApplyAddress: (address: NormalizedAddress) => void;
  onStartEditAddress: (address: NormalizedAddress) => void;
  onDeleteAddress: (addressId: string) => void;
  onToggleAddressForm: () => void;
  onStartNewAddress: () => void;
  onAddressLabelChange: (value: string) => void;
  onDeliveryLine1Change: (value: string) => void;
  onDeliveryLine2Change: (value: string) => void;
  onDeliveryCityChange: (value: string) => void;
  onDeliveryPostalChange: (value: string) => void;
  onDeliveryPhoneChange: (value: string) => void;
  onUseMyLocation: () => void;
  onLocateDeliveryAddress: () => void;
  onToggleSaveAsDefault: () => void;
  onSaveAddress: () => void;
  onDeliveryPreferenceChange: (value: number) => void;
  onDeliveryPreferenceNoteChange: (value: string) => void;
  onPaymentMethodChange: (method: number) => void;
  onToggleWalletCredit: () => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onPlaceOrder: () => void;
  onBrowseDeals?: () => void;
  checkoutError?: string | null;
  groupCheckoutNote?: string | null;
  itemsLocked?: boolean;
  suggestions?: OfferFeedOffer[];
  suggestionsLoading?: boolean;
  suggestionHandlers?: OfferFeedHandlers;
};

function pickupTimeAlreadyPassed(date: string, time: string): boolean {
  const planned = new Date(`${date}T${time}:00`);
  if (Number.isNaN(planned.getTime())) return false;
  return planned.getTime() <= Date.now() - 5 * 60 * 1000;
}

export function CartScreen({
  cart,
  fulfillmentOptions,
  fulfillmentType,
  paymentMethod,
  pickupDate,
  pickupTime,
  pickupNotes,
  storeTodayHours,
  storeWeeklyHours,
  allowBrandSubstitution,
  savedAddresses,
  selectedAddressId,
  showAddressForm,
  editingAddressId,
  addressLabel,
  deliveryLine1,
  deliveryLine2,
  deliveryCity,
  deliveryPostal,
  deliveryPhone,
  deliveryLat,
  deliveryLng,
  locatingDelivery,
  saveAddressAsDefault,
  deliveryDescription,
  deliveryPreference,
  deliveryPreferenceNote,
  walletBalance,
  useWalletCredit,
  loading,
  fulfillmentLoadError,
  onRetryFulfillment,
  onFulfillmentChange,
  onPickupDateChange,
  onPickupTimeChange,
  onPickupNotesChange,
  onToggleBrandSubstitution,
  onApplyAddress,
  onStartEditAddress,
  onDeleteAddress,
  onToggleAddressForm,
  onAddressLabelChange,
  onDeliveryLine1Change,
  onDeliveryLine2Change,
  onDeliveryCityChange,
  onDeliveryPostalChange,
  onDeliveryPhoneChange,
  onUseMyLocation,
  onLocateDeliveryAddress,
  onToggleSaveAsDefault,
  onSaveAddress,
  onPaymentMethodChange,
  onDeliveryPreferenceChange,
  onDeliveryPreferenceNoteChange,
  onToggleWalletCredit,
  onUpdateQuantity,
  onRemoveFromCart,
  onPlaceOrder,
  onBrowseDeals,
  groupCheckoutNote,
  itemsLocked = false,
  suggestions = [],
  suggestionsLoading = false,
  suggestionHandlers,
}: CartScreenProps) {
  const activeFulfillment = fulfillmentOptions.find((o) => o.type === fulfillmentType);
  const hasItems = Boolean(cart && cart.items.length > 0);
  const pickupPassed = fulfillmentType === 0 && pickupTimeAlreadyPassed(pickupDate, pickupTime);
  const pickupHoursError =
    fulfillmentType === 0 ? pickupOutsideStoreHours(pickupDate, pickupTime, storeWeeklyHours) : null;
  const pickupBlocked = pickupPassed || Boolean(pickupHoursError);
  const pickupPastMessage =
    "That pickup time has already passed. Choose a later date or time when you will collect.";
  const pickupBlockMessage = pickupPassed ? pickupPastMessage : pickupHoursError;

  return (
    <>
      <Card>
        <Text style={typography.label}>Items</Text>
        <SectionTitle>{cart?.storeName ? `From ${cart.storeName}` : "Your order"}</SectionTitle>
        <Text style={typography.body}>
          {groupCheckoutNote || "One store per cart — pickup or delivery from that store only."}
        </Text>
        <Text style={{ ...typography.caption, color: colors.muted, marginTop: 6 }}>{APP_ONLY_OFFERS_NOTICE}</Text>
        {!hasItems ? (
          <View style={{ gap: 12 }}>
            <EmptyState title="Your list is empty" hint="Add deals from Home, Deals, or Search." />
            {onBrowseDeals ? (
              <PrimaryButton label="Browse deals" onPress={onBrowseDeals} />
            ) : null}
          </View>
        ) : (
          cart!.items.map((item) => (
            <CartItemRow
              key={item.productId}
              name={item.productName}
              barcode={item.barcode}
              sku={item.sku}
              unitPrice={item.unitPrice}
              discountedUnitPrice={item.discountedUnitPrice}
              quantity={item.quantity}
              imageUrl={item.imageUrl}
              locked={itemsLocked}
              onIncrease={() => {
                if (!itemsLocked) onUpdateQuantity(item.productId, item.quantity + 1);
              }}
              onDecrease={() => {
                if (!itemsLocked) onUpdateQuantity(item.productId, item.quantity - 1);
              }}
              onRemove={() => {
                if (!itemsLocked) onRemoveFromCart(item.productId);
              }}
            />
          ))
        )}
      </Card>

      {hasItems && !itemsLocked && suggestionHandlers && (suggestionsLoading || suggestions.length > 0) ? (
        <Card>
          <Text style={typography.label}>Add to your order</Text>
          <SectionTitle>Deals and related products</SectionTitle>
          <Text style={typography.body}>From this store, so you can add them before checkout.</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={cartSuggestStyles.rail}
          >
            <OfferFeed
              offers={suggestions}
              grid={false}
              compact
              loading={suggestionsLoading}
              showPager={false}
              {...suggestionHandlers}
            />
          </ScrollView>
        </Card>
      ) : null}

      {hasItems ? (
        <Card>
          <Text style={typography.label}>Fulfillment</Text>
          <SectionTitle>How do you want it?</SectionTitle>
          {fulfillmentOptions.length > 0 ? (
            <>
              {fulfillmentOptions.map((option) => (
                <View key={option.type} style={{ gap: 4 }}>
                  <SecondaryButton
                    label={`${FULFILLMENT_LABELS[option.type] ?? "Option"}${option.deliveryFee != null && option.type !== 0 ? (option.deliveryFee > 0 ? ` · ${formatAud(option.deliveryFee)} fee` : " · Free delivery") : ""}${option.etaLabel ? ` · ${option.etaLabel}` : option.etaHours ? ` · ~${option.etaHours}h` : ""}${option.available ? "" : " (unavailable)"}`}
                    onPress={() => {
                      if (!option.available && option.type !== 2) return;
                      onFulfillmentChange(option.type, option.allowedPaymentMethods[0] ?? 0);
                    }}
                    active={fulfillmentType === option.type}
                  />
                  {!option.available && option.blockReason ? (
                    <Text style={typography.caption}>{option.blockReason}</Text>
                  ) : null}
                </View>
              ))}
              {(() => {
                const selected = fulfillmentOptions.find((o) => o.type === fulfillmentType);
                if (!selected || fulfillmentType === 0) return null;
                const fee =
                  selected.deliveryFee != null
                    ? selected.deliveryFee > 0
                      ? formatAud(selected.deliveryFee)
                      : "Free"
                    : null;
                const eta = selected.etaLabel
                  ? selected.etaLabel
                  : selected.etaHours
                    ? `~${selected.etaHours} hour${selected.etaHours === 1 ? "" : "s"}`
                    : null;
                return (
                  <View
                    style={{
                      marginTop: 8,
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: colors.bgMuted,
                      gap: 4,
                    }}
                  >
                    <Text style={{ ...typography.body, fontWeight: "700" }}>Delivery summary</Text>
                    {fee ? (
                      <Text style={typography.body}>
                        Delivery fee: {fee}
                        {eta ? ` · ETA ${eta}` : ""}
                      </Text>
                    ) : eta ? (
                      <Text style={typography.body}>ETA {eta}</Text>
                    ) : (
                      <Text style={typography.body}>Fee appears in the order summary below before you place the order.</Text>
                    )}
                  </View>
                );
              })()}
              {(() => {
                const reason =
                  fulfillmentOptions.find((o) => o.type === fulfillmentType && !o.available)?.blockReason ??
                  fulfillmentOptions.find((o) => o.type !== 0 && !o.available && o.blockReason)?.blockReason;
                return reason ? (
                  <Text style={{ color: colors.warning, marginTop: 6 }}>{reason}</Text>
                ) : null;
              })()}
            </>
          ) : fulfillmentLoadError ? (
            <View style={{ gap: 10 }}>
              <EmptyState title="Delivery options did not load" hint={fulfillmentLoadError} />
              {onRetryFulfillment ? (
                <SecondaryButton label="Try again" onPress={onRetryFulfillment} />
              ) : null}
            </View>
          ) : (
            <EmptyState title="Loading options" hint="Fulfillment options will appear shortly." />
          )}

          {fulfillmentType === 0 ? (
            <>
              <Text style={typography.label}>When will you collect?</Text>
              <Text style={{ ...typography.body, color: colors.muted, marginBottom: 6 }}>
                Pickup must be during store opening hours
                {storeTodayHours ? ` (today: ${storeTodayHours})` : ""}.
              </Text>
              <DateField
                label="Pickup date"
                value={pickupDate}
                onChange={onPickupDateChange}
                minimumDate={new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
              />
              <TimeField label="Pickup time" value={pickupTime} onChange={onPickupTimeChange} />
              {pickupBlockMessage ? (
                <View style={{ marginTop: 8 }}>
                  <StatusBanner type="error" message={pickupBlockMessage} />
                </View>
              ) : null}
              <Text style={typography.body}>
                Pay online to confirm — the store only receives your click & collect list after payment succeeds.
              </Text>
              <Text style={{ ...typography.caption, color: colors.muted, marginTop: 6 }}>
                Show this Inficart order at the counter so your app price is applied. Walk-in shelf prices may differ.
              </Text>
            </>
          ) : (
            <>
              {deliveryDescription ? (
                <Text style={{ ...typography.body, marginBottom: 8 }}>{deliveryDescription}</Text>
              ) : null}
              <Text style={typography.label}>Delivery instructions</Text>
              {DELIVERY_PREFERENCE_OPTIONS.map((opt) => (
                <SecondaryButton
                  key={opt.value}
                  label={opt.label}
                  onPress={() => onDeliveryPreferenceChange(opt.value)}
                  active={deliveryPreference === opt.value}
                />
              ))}
              {deliveryPreference === 4 ? (
                <PremiumInput
                  value={deliveryPreferenceNote}
                  onChangeText={onDeliveryPreferenceNoteChange}
                  placeholder="Describe where to leave the order, gate codes, etc."
                  multiline
                />
              ) : null}
              <Text style={typography.label}>Delivery address</Text>
              {savedAddresses.length > 0 ? (
                <>
                  <Text style={typography.body}>Saved addresses</Text>
                  {savedAddresses.map((address) => (
                    <React.Fragment key={address.addressId}>
                      <SecondaryButton
                        label={`${address.isDefault ? "★ " : ""}${address.label} — ${address.line1}, ${address.city}`}
                        onPress={() => onApplyAddress(address)}
                        active={selectedAddressId === address.addressId}
                      />
                      <ButtonRow>
                        <SecondaryButton label="Edit" onPress={() => onStartEditAddress(address)} compact />
                        <SecondaryButton
                          label="Delete"
                          onPress={() => {
                            void confirmAction("Delete address?", "This cannot be undone.", "Delete", "Cancel").then((ok) => {
                              if (ok) onDeleteAddress(address.addressId);
                            });
                          }}
                          compact
                        />
                      </ButtonRow>
                    </React.Fragment>
                  ))}
                </>
              ) : (
                <Text style={typography.body}>No saved addresses yet — add one below or use GPS.</Text>
              )}
              <ButtonRow>
                <SecondaryButton
                  label={showAddressForm ? "Hide form" : editingAddressId ? "Editing…" : "Add address"}
                  onPress={onToggleAddressForm}
                />
                {showAddressForm || savedAddresses.length === 0 || !selectedAddressId ? (
                  <PrimaryButton
                    label={
                      locatingDelivery
                        ? "Getting location…"
                        : deliveryLat != null
                          ? "✓ Location captured"
                          : "Use my location"
                    }
                    onPress={onUseMyLocation}
                    disabled={locatingDelivery}
                  />
                ) : null}
              </ButtonRow>
              {showAddressForm || savedAddresses.length === 0 || !selectedAddressId ? (
                <>
                  <PremiumInput value={addressLabel} onChangeText={onAddressLabelChange} placeholder="Label (Home, Work)" />
                  <Text style={typography.body}>
                    Enter the home address where items should be delivered. We check the store radius against that address, not where your phone is now.
                  </Text>
                  {formatFixed(deliveryLat, 5) && formatFixed(deliveryLng, 5) ? (
                    <Text style={{ ...typography.body, fontSize: 13, color: colors.muted }}>
                      Delivery pin: {formatFixed(deliveryLat, 5)}, {formatFixed(deliveryLng, 5)}
                    </Text>
                  ) : (
                    <Text style={{ ...typography.caption, color: colors.muted }}>
                      Tap Use my location above, or enter the address and locate it below.
                    </Text>
                  )}
                  <PremiumInput value={deliveryLine1} onChangeText={onDeliveryLine1Change} placeholder="Street address" />
                  <PremiumInput value={deliveryLine2} onChangeText={onDeliveryLine2Change} placeholder="Apt / unit (optional)" />
                  <PremiumInput value={deliveryCity} onChangeText={onDeliveryCityChange} placeholder="City" />
                  <PremiumInput value={deliveryPostal} onChangeText={onDeliveryPostalChange} placeholder="Postcode" />
                  <SecondaryButton
                    label={locatingDelivery ? "Looking up address..." : deliveryLat != null ? "Address located - update pin" : "Locate this address"}
                    onPress={onLocateDeliveryAddress}
                    active={deliveryLat != null}
                    disabled={locatingDelivery}
                  />
                  <PremiumInput
                    value={deliveryPhone}
                    onChangeText={onDeliveryPhoneChange}
                    placeholder="Phone (04XX XXX XXX)"
                    keyboardType="phone-pad"
                  />
                  <SecondaryButton
                    label={saveAddressAsDefault ? "★ Default address" : "Set as default"}
                    onPress={onToggleSaveAsDefault}
                    active={saveAddressAsDefault}
                  />
                  <PrimaryButton
                    label={editingAddressId ? "Update address" : "Save address"}
                    onPress={onSaveAddress}
                    disabled={loading}
                  />
                </>
              ) : (
                <>
                  <Text style={{ ...typography.label, marginTop: 4 }}>Selected address</Text>
                  <Text style={{ ...typography.body, color: colors.text, marginTop: 4 }}>
                    {formatDeliveryAddress(
                      {
                        line1: deliveryLine1,
                        line2: deliveryLine2,
                        city: deliveryCity,
                        postalCode: deliveryPostal,
                        phone: deliveryPhone,
                      },
                      { includePhone: true }
                    )}
                  </Text>
                  {formatFixed(deliveryLat, 5) && formatFixed(deliveryLng, 5) ? (
                    <Text style={{ ...typography.body, fontSize: 13, color: colors.muted, marginTop: 4 }}>
                      Delivery pin: {formatFixed(deliveryLat, 5)}, {formatFixed(deliveryLng, 5)}
                    </Text>
                  ) : (
                    <SecondaryButton
                      label={locatingDelivery ? "Getting location…" : "Locate this address"}
                      onPress={onLocateDeliveryAddress}
                      disabled={locatingDelivery}
                    />
                  )}
                </>
              )}
            </>
          )}
          <PremiumInput value={pickupNotes} onChangeText={onPickupNotesChange} placeholder="Optional note for the store" multiline />
          <Text style={typography.label}>If an item is unavailable</Text>
          <SecondaryButton
            label="Substitute with similar item"
            onPress={() => {
              if (!allowBrandSubstitution) onToggleBrandSubstitution();
            }}
            active={allowBrandSubstitution}
          />
          <SecondaryButton
            label="No substitutes"
            onPress={() => {
              if (allowBrandSubstitution) onToggleBrandSubstitution();
            }}
            active={!allowBrandSubstitution}
          />
          <Text style={{ ...typography.body, color: colors.muted, fontSize: 13 }}>
            {allowBrandSubstitution
              ? "If your brand is unavailable, store may replace with a similar product and confirm with you if price differs."
              : "If unavailable, skip that item and contact you."}
          </Text>
        </Card>
      ) : null}

      {hasItems ? (
        <Card>
          <Text style={typography.label}>Pay</Text>
          <SectionTitle>Review & place order</SectionTitle>
          <Text style={typography.label}>Payment</Text>
          {(activeFulfillment?.allowedPaymentMethods ?? [2]).map((pm) => {
            const selected = paymentMethod === pm;
            const label = PAYMENT_LABELS[pm] ?? "Payment";
            return (
              <Pressable
                key={pm}
                onPress={() => onPaymentMethodChange(pm)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                style={[payStyles.option, selected && payStyles.optionSelected]}
              >
                <View style={[payStyles.radio, selected && payStyles.radioSelected]}>
                  {selected ? <View style={payStyles.dot} /> : null}
                </View>
                <Text style={[payStyles.optionLabel, selected && payStyles.optionLabelSelected]}>{label}</Text>
              </Pressable>
            );
          })}
          {fulfillmentType === 0 ? (
            <Text style={typography.body}>Click & collect — online payment only. Store is notified after you pay.</Text>
          ) : null}
          {fulfillmentType === 1 ? (
            <Text style={typography.body}>Store delivery — the supermarket delivers to your address.</Text>
          ) : null}
          {walletBalance > 0 ? (
            <>
              <Text style={typography.label}>Wallet</Text>
              <Text style={typography.body}>
                Store credit for this shop: {formatAud(walletBalance)}. Applies only at this store.
              </Text>
              <SecondaryButton
                label={useWalletCredit ? `Using wallet (${formatAud(walletBalance)})` : "Don't use wallet"}
                onPress={onToggleWalletCredit}
                active={useWalletCredit}
              />
            </>
          ) : null}
          {fulfillmentType !== 0 ? (
            <View style={{ marginBottom: 10 }}>
              <Text style={typography.label}>Delivering to</Text>
              <Text style={{ ...typography.body, color: colors.text, marginTop: 4 }}>
                {formatDeliveryAddress(
                  {
                    line1: deliveryLine1,
                    line2: deliveryLine2,
                    city: deliveryCity,
                    postalCode: deliveryPostal,
                    phone: deliveryPhone,
                  },
                  { includePhone: true }
                ) || "Add a delivery address above before placing your order."}
              </Text>
            </View>
          ) : null}
          <CartSummary
            subtotal={cart!.subtotal}
            deliveryFee={
              fulfillmentOptions.find((o) => o.type === fulfillmentType && o.available)?.deliveryFee
              ?? fulfillmentOptions.find((o) => o.type === fulfillmentType)?.deliveryFee
              ?? 0
            }
            fulfillmentLabel={FULFILLMENT_LABELS[fulfillmentType] ?? "Fulfillment"}
            paymentLabel={PAYMENT_LABELS[paymentMethod] ?? undefined}
            addressSummary={
              fulfillmentType === 0
                ? undefined
                : formatDeliveryAddress({
                    line1: deliveryLine1,
                    line2: deliveryLine2,
                    city: deliveryCity,
                    postalCode: deliveryPostal,
                  }) || "No address selected"
            }
            itemCount={cart!.items.reduce((sum, item) => sum + item.quantity, 0)}
            walletBalance={walletBalance}
            useWalletCredit={useWalletCredit}
            serviceFeeOnline={fulfillmentType !== 0 && paymentMethod === 1}
            itemMarkupAmount={Math.round(cart!.items.reduce((sum, item) => sum + item.quantity, 0) * 10) / 100}
          />
          {fulfillmentType !== 0 && paymentMethod === 1 ? (
            <Text style={typography.body}>
              Cash on delivery: you pay the service fee and the item amount above the store price by card now, and the store price in cash at the door.
            </Text>
          ) : null}
          <ButtonRow>
            <PrimaryButton
              label="Place order"
              onPress={onPlaceOrder}
              disabled={
                loading ||
                pickupBlocked ||
                !fulfillmentOptions.some((o) => o.type === fulfillmentType && o.available)
              }
            />
          </ButtonRow>
          {pickupBlockMessage ? (
            <View style={{ marginTop: 10 }}>
              <StatusBanner type="error" message={pickupBlockMessage} />
            </View>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

const cartSuggestStyles = StyleSheet.create({
  rail: {
    paddingTop: spacing.sm,
    paddingRight: spacing.sm,
  },
});

const payStyles = StyleSheet.create({
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.bg,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryDim,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: {
    borderColor: colors.primaryMuted,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  optionLabel: {
    ...typography.body,
    color: colors.text,
    fontWeight: "600",
  },
  optionLabelSelected: {
    color: colors.text,
  },
});


