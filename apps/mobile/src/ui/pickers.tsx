import { createElement, useEffect, useRef, useState } from "react";
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { hoursText, rangesOf, spoken } from "@shared/hours";
import { Act, Button } from "./button";
import { haptic } from "./haptics";
import { Icon, type IconName } from "./icon";
import { Sheet } from "./sheet";
import { ErrorText, Muted, Text } from "./text";
import { color, font, radius, useTheme } from "./theme";
import { dateToDay, dateToTime, dayToDate, dayWords, hoursProblem, MONTH_SHORT, monthOf, monthText, monthWords, timeToDate } from "./when";

/**
 * Fields that are chosen, never typed: a clock time, a day, a month and year, and opening hours.
 * Each opens the phone's own picker (Android's dialog; on iPhone a sheet with the wheel; on the
 * web build the browser's). Values stay plain text: "HH:MM", "YYYY-MM-DD", "MM/YYYY", and hours
 * as customers read them ("6:30 am to 10:30 pm").
 */

type Limits = { min?: Date; max?: Date };
type Mode = "time" | "date";

interface Common {
  label?: string;
  /** What a screen reader calls the field when it has no label shown. */
  name?: string;
  placeholder?: string;
  error?: string | null;
  /** Marks the box wrong without words under it (the words are shown elsewhere). */
  invalid?: boolean;
  hint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** The box a chosen value sits in: the same 48 px box as Field, pressed to choose. */
function PickBox({ label, name, text, placeholder, icon, error, invalid, hint, onPress, testID, style, web }: Common & { text: string; icon: IconName; onPress: () => void; web?: { type: "time" | "date"; value: string; onValue: (v: string) => void; min?: string; max?: string } }) {
  const theme = useTheme();
  const bad = Boolean(error || invalid);
  const edge = bad ? color.alert : theme.night ? theme.rule : color.rule;
  const box: StyleProp<ViewStyle> = { flexDirection: "row", alignItems: "center", gap: 8, height: 48, paddingHorizontal: bad ? 13 : 14, borderWidth: bad ? 2 : 1, borderColor: edge, borderRadius: radius.control, backgroundColor: theme.field };
  const said = `${name ?? label ?? ""}, ${text || "not chosen"}`;
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text size={15} weight={600} lh={1.4}>
          {label}
        </Text>
      ) : null}
      {Platform.OS === "web" && web ? (
        // The web build: the browser's own picker, in the same box.
        <View style={box}>
          {createElement("input", {
            type: web.type,
            value: web.value,
            min: web.min,
            max: web.max,
            "aria-label": name ?? label,
            "data-testid": testID,
            onChange: (event: { target: { value: string } }) => web.onValue(event.target.value),
            style: { flex: 1, minWidth: 0, border: 0, background: "transparent", color: theme.text, fontFamily: font.body, fontSize: 16, outline: "none" },
          })}
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={said} accessibilityHint="Opens a picker" onPress={onPress} testID={testID} style={({ pressed }) => [box, { opacity: pressed ? 0.7 : 1 }]}>
          <Text style={{ flex: 1 }} numberOfLines={1} color={text ? theme.text : theme.muted}>
            {text || placeholder}
          </Text>
          <Icon name={icon} size={18} color={theme.muted} />
        </Pressable>
      )}
      {error ? <ErrorText>{error}</ErrorText> : hint ? <Muted size={14}>{hint}</Muted> : null}
    </View>
  );
}

/**
 * Opens the phone's own picker for a time or a day: Android's dialog at once, or on iPhone a sheet
 * with the wheel and Done (render `sheet`). `onPick` gets the chosen Date on the phone's clock.
 */
export function usePicker(mode: Mode, title: string, onPick: (date: Date) => void) {
  const [ios, setIos] = useState<{ value: Date; limits: Limits } | null>(null);
  const open = (value: Date, limits: Limits = {}) => {
    haptic.select();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value, mode, is24Hour: false, minimumDate: limits.min, maximumDate: limits.max, onValueChange: (_event, date) => onPick(date) });
      return;
    }
    setIos({ value, limits });
  };
  const sheet =
    Platform.OS === "ios" ? (
      <Sheet open={ios !== null} onClose={() => setIos(null)} label={title} title={title}>
        {ios ? (
          <DateTimePicker
            value={ios.value}
            mode={mode}
            display="spinner"
            minimumDate={ios.limits.min}
            maximumDate={ios.limits.max}
            // Sheets are always light (sheet.tsx), so the wheel is too.
            themeVariant="light"
            textColor={color.ink}
            onValueChange={(_event, date) => setIos({ ...ios, value: date })}
          />
        ) : null}
        <Button
          size="lg"
          full
          onPress={() => {
            if (ios) onPick(ios.value);
            setIos(null);
          }}
        >
          Done
        </Button>
      </Sheet>
    ) : null;
  return { open, sheet };
}

/** A clock time, chosen on the phone's clock picker; the value is "HH:MM" (24-hour), shown as "6:30 am". */
export function TimeField({ value, onChange, start, placeholder = "Choose a time", ...rest }: Common & { value: string; onChange: (time: string) => void; /** Where the clock starts when nothing is chosen yet ("HH:MM"). */ start?: string }) {
  const title = rest.label ?? rest.name ?? "Choose a time";
  const picker = usePicker("time", title, (date) => onChange(dateToTime(date)));
  return (
    <>
      <PickBox
        {...rest}
        text={value ? spoken(value) : ""}
        placeholder={placeholder}
        icon="clock"
        onPress={() => picker.open(timeToDate(value, start))}
        web={{ type: "time", value, onValue: onChange }}
      />
      {picker.sheet}
    </>
  );
}

/** A day, chosen on the phone's calendar; the value is "YYYY-MM-DD", shown as "Thu, 24 Dec 2026". */
export function DateField({ value, onChange, min, max, placeholder = "Choose a date", ...rest }: Common & { value: string; onChange: (day: string) => void; /** The first and last days that can be chosen ("YYYY-MM-DD"). */ min?: string; max?: string }) {
  const title = rest.label ?? rest.name ?? "Choose a date";
  const picker = usePicker("date", title, (date) => onChange(dateToDay(date)));
  const limits = { min: min ? dayToDate(min) : undefined, max: max ? dayToDate(max) : undefined };
  return (
    <>
      <PickBox
        {...rest}
        text={dayWords(value)}
        placeholder={placeholder}
        icon="calendar"
        onPress={() => picker.open(dayToDate(value, min), limits)}
        web={{ type: "date", value, onValue: onChange, min, max }}
      />
      {picker.sheet}
    </>
  );
}

/** India's month and year now. */
function indiaMonth() {
  const india = new Date(Date.now() + 330 * 60_000);
  return { month: india.getUTCMonth() + 1, year: india.getUTCFullYear() };
}

/**
 * A month and year, such as when a licence expires: chosen in a sheet of years and months. The value
 * is "MM/YYYY", shown as "March 2028". Months before `from` (this month, unless given) can't be chosen.
 */
export function MonthField({ value, onChange, years = 11, from, placeholder = "Choose month and year", ...rest }: Common & { value: string; onChange: (text: string) => void; years?: number; from?: { month: number; year: number } }) {
  const first = from ?? indiaMonth();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(() => monthOf(value) ?? first);
  const title = rest.label ?? rest.name ?? "Choose month and year";
  const allowed = (month: number, year: number) => year > first.year || (year === first.year && month >= first.month);
  return (
    <>
      <PickBox
        {...rest}
        text={monthWords(value)}
        placeholder={placeholder}
        icon="calendar"
        onPress={() => {
          haptic.select();
          setPick(monthOf(value) ?? first);
          setOpen(true);
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} label={title} title={title}>
        <Text weight={600}>Year</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Year" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {Array.from({ length: years }, (_, i) => first.year + i).map((year) => (
            <Choice key={year} on={pick.year === year} label={String(year)} onPress={() => setPick({ year, month: allowed(pick.month, year) ? pick.month : first.month })} />
          ))}
        </View>
        <Text weight={600} style={{ marginTop: 16 }}>
          Month
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Month" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {MONTH_SHORT.map((word, i) => (
            <Choice key={word} on={pick.month === i + 1} label={word} disabled={!allowed(i + 1, pick.year)} onPress={() => setPick({ ...pick, month: i + 1 })} width={64} />
          ))}
        </View>
        <Button
          size="lg"
          full
          style={{ marginTop: 20 }}
          onPress={() => {
            onChange(monthText(pick.month, pick.year));
            setOpen(false);
          }}
        >
          {`Done, ${monthWords(monthText(pick.month, pick.year))}`}
        </Button>
      </Sheet>
    </>
  );
}

/** One choice in a sheet: black when chosen. */
function Choice({ on, label, onPress, disabled, width }: { on: boolean; label: string; onPress: () => void; disabled?: boolean; width?: number }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={4}
      style={{
        height: 40,
        minWidth: width ?? 72,
        paddingHorizontal: 12,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.round,
        borderWidth: 1,
        borderColor: on ? color.ink : theme.night ? theme.rule : color.rule,
        backgroundColor: on ? color.ink : theme.field,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text size={15} weight={600} color={on ? color.paper : theme.text}>
        {label}
      </Text>
    </Pressable>
  );
}

const rowsOf = (hours: string): [string, string][] => {
  const r = rangesOf(hours).slice(0, 2);
  return r.length ? r : [["", ""]];
};

/**
 * Opening hours: when the shop opens and closes, and again after a break if it shuts in the
 * afternoon. Kept as customers read them ("6:30 am to 11:30 am, 5:30 pm to 10:00 pm"); `onChange`
 * also says what is missing or wrong (null when the hours are good), for the screen's own check.
 */
export function HoursPicker({ label, value, onChange, error, hint, required = true, testID, style }: { label: string; value: string; onChange: (hours: string, problem: string | null) => void; error?: string | null; hint?: string; required?: boolean; testID?: string; style?: StyleProp<ViewStyle> }) {
  const [rows, setRows] = useState(() => rowsOf(value));
  const latest = useRef(rows);
  useEffect(() => {
    latest.current = rows;
  });
  // A change from outside (another device, Discard) shows the saved hours.
  useEffect(() => {
    if (value !== hoursText(latest.current)) setRows(rowsOf(value));
  }, [value]);
  const update = (next: [string, string][]) => {
    setRows(next);
    onChange(hoursText(next), hoursProblem(next, required));
  };
  const bad = Boolean(error);
  return (
    <View style={[{ gap: 6 }, style]} accessibilityLabel={label} testID={testID}>
      <Text size={15} weight={600} lh={1.4}>
        {label}
      </Text>
      {rows.map(([a, b], i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TimeField name={i ? "Opens again at" : "Opens at"} placeholder="Opens" value={a} start={i ? "17:00" : "09:00"} invalid={bad} onChange={(t) => update(rows.map((r, j) => (j === i ? [t, r[1]] : r)) as [string, string][])} style={{ flex: 1 }} testID={testID ? `${testID}-open-${i}` : undefined} />
          <Muted size={14}>to</Muted>
          <TimeField name={i ? "Closes again at" : "Closes at"} placeholder="Closes" value={b} start={i ? "22:00" : "21:00"} invalid={bad} onChange={(t) => update(rows.map((r, j) => (j === i ? [r[0], t] : r)) as [string, string][])} style={{ flex: 1 }} testID={testID ? `${testID}-close-${i}` : undefined} />
        </View>
      ))}
      <Text size={15}>
        {rows.length === 1 ? (
          <Act weight={600} onPress={() => update([...rows, ["", ""]])}>
            Add hours after a break
          </Act>
        ) : (
          <Act weight={600} onPress={() => update(rows.slice(0, 1))}>
            Remove the hours after the break
          </Act>
        )}
      </Text>
      {error ? <ErrorText>{error}</ErrorText> : hint ? <Muted size={14}>{hint}</Muted> : null}
    </View>
  );
}
