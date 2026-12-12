import React, { createElement, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { colors, radii, spacing, typography, fonts } from "../theme";

function parseDateOnly(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function parseTimeOnly(value: string): Date {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  const now = new Date();
  if (!m) return now;
  now.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return now;
}

function toDateValue(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function toTimeValue(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Android date dialogs treat bound clock times as part of the limit — use local midnight / end of day. */
function startOfLocalDay(d: Date = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfLocalDay(d: Date = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

const webStyle: Record<string, string | number> = {
  width: "100%",
  boxSizing: "border-box",
  backgroundColor: colors.bgInput,
  color: colors.text,
  borderWidth: 1,
  borderStyle: "solid",
  borderColor: colors.border,
  borderRadius: radii.md,
  paddingTop: 12,
  paddingBottom: 12,
  paddingLeft: 14,
  paddingRight: 14,
  fontSize: 16,
  fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  minHeight: 48,
};

type DateFieldProps = {
  value: string;
  onChange: (yyyyMmDd: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  label?: string;
};

function clampDateValue(value: string, minimumDate?: Date, maximumDate?: Date): string {
  const parsed = parseDateOnly(value);
  let next = parsed;
  if (minimumDate) {
    const min = startOfLocalDay(minimumDate);
    if (next < min) next = min;
  }
  if (maximumDate) {
    const max = startOfLocalDay(maximumDate);
    if (next > max) next = max;
  }
  return toDateValue(next);
}

export function DateField({ value, onChange, minimumDate, maximumDate, label }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseDateOnly(value || toDateValue(new Date())), [value]);
  const minDate = useMemo(
    () => (minimumDate ? startOfLocalDay(minimumDate) : undefined),
    // Compare calendar day only so parent `new Date()` each render does not thrash the dialog.
    [minimumDate ? toDateValue(minimumDate) : ""]
  );
  const maxDate = useMemo(
    () => (maximumDate ? endOfLocalDay(maximumDate) : undefined),
    [maximumDate ? toDateValue(maximumDate) : ""]
  );

  function commitDate(date: Date) {
    onChange(clampDateValue(toDateValue(date), minimumDate, maximumDate));
  }

  function openAndroidDate() {
    DateTimePickerAndroid.open({
      value: selected,
      mode: "date",
      minimumDate: minDate,
      maximumDate: maxDate,
      onChange: (event: DateTimePickerEvent, date?: Date) => {
        if (event.type !== "set" || !date) return;
        commitDate(date);
      },
    });
  }

  if (Platform.OS === "web") {
    return (
      <View style={styles.wrap}>
        {label ? <Text style={typography.label}>{label}</Text> : null}
        {createElement("input", {
          type: "date",
          value: value || "",
          min: minDate ? toDateValue(minDate) : undefined,
          max: maxDate ? toDateValue(maxDate) : undefined,
          onChange: (e: { target: { value: string } }) => {
            if (e.target.value) onChange(clampDateValue(e.target.value, minimumDate, maximumDate));
          },
          style: webStyle,
          "aria-label": label ?? "Date",
        })}
      </View>
    );
  }

  if (Platform.OS === "android") {
    return (
      <View style={styles.wrap}>
        {label ? <Text style={typography.label}>{label}</Text> : null}
        <Pressable style={styles.nativeBtn} onPress={openAndroidDate}>
          <Text style={styles.nativeBtnText}>{value || "Select date"}</Text>
          <Text style={styles.nativeHint}>Calendar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {label ? <Text style={typography.label}>{label}</Text> : null}
      <Pressable style={styles.nativeBtn} onPress={() => setOpen((current) => !current)}>
        <Text style={styles.nativeBtnText}>{value || "Select date"}</Text>
        <Text style={styles.nativeHint}>{open ? "Close" : "Calendar"}</Text>
      </Pressable>
      {open ? (
        <View style={styles.picker}>
          <DateTimePicker
            value={selected}
            mode="date"
            display="spinner"
            minimumDate={minDate}
            maximumDate={maxDate}
            onChange={(_, date) => {
              if (date) commitDate(date);
            }}
          />
          <Pressable style={styles.doneBtn} onPress={() => setOpen(false)}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

type TimeFieldProps = {
  value: string;
  onChange: (hhMm: string) => void;
  label?: string;
};

export function TimeField({ value, onChange, label }: TimeFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseTimeOnly(value || "10:00"), [value]);

  function openAndroidTime() {
    DateTimePickerAndroid.open({
      value: selected,
      mode: "time",
      is24Hour: true,
      onChange: (event: DateTimePickerEvent, date?: Date) => {
        if (event.type !== "set" || !date) return;
        onChange(toTimeValue(date));
      },
    });
  }

  if (Platform.OS === "web") {
    return (
      <View style={styles.wrap}>
        {label ? <Text style={typography.label}>{label}</Text> : null}
        {createElement("input", {
          type: "time",
          value: value || "",
          onChange: (e: { target: { value: string } }) => {
            if (e.target.value) onChange(e.target.value);
          },
          style: webStyle,
          "aria-label": label ?? "Time",
        })}
      </View>
    );
  }

  if (Platform.OS === "android") {
    return (
      <View style={styles.wrap}>
        {label ? <Text style={typography.label}>{label}</Text> : null}
        <Pressable style={styles.nativeBtn} onPress={openAndroidTime}>
          <Text style={styles.nativeBtnText}>{value || "Select time"}</Text>
          <Text style={styles.nativeHint}>Clock</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {label ? <Text style={typography.label}>{label}</Text> : null}
      <Pressable style={styles.nativeBtn} onPress={() => setOpen((current) => !current)}>
        <Text style={styles.nativeBtnText}>{value || "Select time"}</Text>
        <Text style={styles.nativeHint}>{open ? "Close" : "Clock"}</Text>
      </Pressable>
      {open ? (
        <View style={styles.picker}>
          <DateTimePicker
            value={selected}
            mode="time"
            is24Hour
            display="spinner"
            onChange={(_, date) => {
              if (date) onChange(toTimeValue(date));
            }}
          />
          <Pressable style={styles.doneBtn} onPress={() => setOpen(false)}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  nativeBtn: {
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  nativeBtnText: { color: colors.text, fontSize: 16, fontFamily: fonts.semibold },
  nativeHint: { color: colors.muted, fontSize: 13 },
  picker: { gap: 8 },
  doneBtn: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  doneText: { color: colors.onPrimary, fontSize: 15, fontFamily: fonts.bold },
});
