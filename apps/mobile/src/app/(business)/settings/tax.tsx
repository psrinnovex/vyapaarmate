import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, ErrorText, Field, FlashOnChange, haptic, Icon, Muted, Screen, Sheet, Slip, Text, toast } from "@/ui";
import { pickDocument, SYNC_MODE, uploadMedia, useClient, type Picked } from "@/sync";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { KeyLines, Note, RadioRows, TitleHead } from "@/screens/business/forms";
import { isFood } from "@shared/sync/model";
import { mb } from "@/screens/business/join/logic";
import { useKeptAction, useShop } from "@/screens/business/settings/board";

const GST_TYPES = {
  regular: { label: "Registered, GST 5%", bills: "Tax invoice, CGST and SGST 2.5% each", bps: 500 },
  regular18: { label: "Registered, GST 18%", bills: "Tax invoice, CGST and SGST 9% each", bps: 1800 },
  composition: { label: "Composition scheme", bills: "Bill of supply, no GST charged to customers", bps: 0 },
  none: { label: "Not registered", bills: "Bill, no GST charged", bps: 0 },
} as const;
type GstType = keyof typeof GST_TYPES;
const gstTypeOf = (gstin: string, bps: number): GstType => (!gstin.trim() ? "none" : bps === 0 ? "composition" : bps === 1800 ? "regular18" : "regular");
const remote = SYNC_MODE === "remote";

/** B43 Tax and licences: the GST type (and GSTIN) bills use, and, where it applies, the FSSAI licence with its renewal. */
export default function TaxSettings() {
  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead title="Tax and licences" back={routes.business.more} />
      <GstCard />
      <FssaiCard />
    </Screen>
  );
}

function GstCard() {
  const shop = useShop();
  const client = useClient();
  const [kept, setKept] = useKeptAction<{ type: GstType; gstin: string } | null>("gst", null);
  // Real data: the shop's own GSTIN and the rate its bills charge; the demo starts from the board's sample.
  const gst = remote ? { type: gstTypeOf(shop?.gstin ?? "", shop?.gstBps ?? 0), gstin: shop?.gstin ?? "" } : { type: kept?.type ?? "regular", gstin: kept?.gstin ?? "37ABCDE1234F1ZZ" };
  const change = remote && shop?.pendingChange && !shop.pendingChange.declined ? shop.pendingChange.patch : {};
  const pending = "gstin" in change ? (change.gstin ?? "") : null;
  const approved = shop?.status === "APPROVED";
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<GstType>(gst.type);
  const [value, setValue] = useState(gst.gstin);
  const [tried, setTried] = useState(false);
  const problem = type === "none" ? null : CHECKS.gstin(value);

  const save = () => {
    setTried(true);
    if (problem) return haptic.error();
    const next = { type, gstin: type === "none" ? "" : value.trim().toUpperCase() };
    if (remote) {
      if (!shop) return;
      const patch: { gstin?: string; gstBps?: number } = {};
      if (next.gstin !== (shop.gstin ?? "")) patch.gstin = next.gstin;
      if (type !== "none" && GST_TYPES[type].bps !== shop.gstBps) patch.gstBps = GST_TYPES[type].bps;
      if (!Object.keys(patch).length) return setOpen(false);
      if (!client.mutate("shop.update", { shopId: shop.id, patch }).ok) return;
      setOpen(false);
      haptic.success();
      toast(patch.gstin !== undefined && approved ? "Sent to the VyapaarMate team, bills use the new GSTIN once they check it" : "Saved, new bills use this from now on", { tone: "ok" });
      return;
    }
    const before = kept;
    setKept(next);
    setOpen(false);
    haptic.success();
    toast("Saved, new bills use this from now on", { tone: "ok", action: { label: "Undo", onPress: () => setKept(before) } });
  };
  const t = GST_TYPES[gst.type];
  const sac = (remote ? shop?.kind === "tiffin" || shop?.kind === "kitchen" : true) && gst.type !== "none";
  return (
    <Card style={{ padding: 16, marginTop: 8 }}>
      <KeyLines
        lines={[
          [
            "GST type",
            <FlashOnChange key="t" value={t.label}>
              <Text size={15}>{t.label}</Text>
            </FlashOnChange>,
          ],
          ...(gst.type !== "none" ? ([["GSTIN", gst.gstin || "Not added"]] as [string, string][]) : []),
          ...(pending !== null ? ([["Waiting for the team", pending ? `GSTIN ${pending}` : "Remove the GSTIN"]] as [string, string][]) : []),
          ["Bills say", t.bills],
          ...(sac ? ([["Default item code", "SAC 996331"]] as [string, string][]) : []),
        ]}
      />
      <Button
        tone="out"
        size="sm"
        style={{ marginTop: 12 }}
        onPress={() => {
          setType(gst.type);
          setValue(gst.gstin);
          setTried(false);
          setOpen(true);
        }}
      >
        Change GST type
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Change GST type" title="Change GST type">
        <View style={{ gap: 12 }}>
          <RadioRows
            label="GST type"
            value={type}
            onPick={setType}
            options={[
              { value: "none", label: "Not registered for GST" },
              { value: "composition", label: "Composition scheme, no GST on bills" },
              { value: "regular", label: "Registered, regular GST 5%" },
              { value: "regular18", label: "Registered, GST 18%, like a restaurant in a hotel with rooms over ₹7,500" },
            ]}
          />
          {type !== "none" && (
            <Field
              label="GSTIN"
              value={value}
              onChangeText={(v) => setValue(v.toUpperCase().replace(/\s/g, ""))}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={15}
              returnKeyType="done"
              onSubmitEditing={save}
              post={!problem ? <Chip tone="ok">Checked</Chip> : undefined}
              error={tried ? problem : null}
            />
          )}
          <Muted size={14}>{remote && approved ? "A new GSTIN waits for the VyapaarMate team to check it, bills already sent keep their wording" : "Bills already sent keep their wording, ask your accountant if you are unsure"}</Muted>
          <Button size="lg" full onPress={save} haptic="none">
            Save GST type
          </Button>
        </View>
      </Sheet>
    </Card>
  );
}

function FssaiCard() {
  const shop = useShop();
  const [renewed, setRenewed] = useKeptAction<{ name: string; validTo: string } | null>("fssai", null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<(Picked & { size: number }) | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [validTo, setValidTo] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const number = remote ? shop?.fssai || "" : "10019022000123";
  const validProblem = CHECKS.validTo(validTo);

  const choose = async () => {
    try {
      const picked = await pickDocument();
      if (!picked) return;
      const size = await fetch(picked.uri)
        .then((r) => r.blob())
        .then((b) => b.size)
        .catch(() => 0);
      if (size > 5 * 1048576) return setFileError("Choose a file up to 5 MB.");
      setFileError(null);
      setFile({ ...picked, size });
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };

  const save = async () => {
    setTried(true);
    if (!file) setFileError("Choose the renewed certificate (photo or PDF).");
    if (!file || validProblem) return haptic.error();
    setBusy(true);
    if (remote) {
      try {
        await uploadMedia(file, { purpose: "document", label: "renewal", shopId: shop?.id ?? null });
      } catch (error) {
        setBusy(false);
        setFileError(error instanceof Error ? error.message : "The upload failed. Try again.");
        return haptic.error();
      }
    }
    setBusy(false);
    setRenewed({ name: file.name, validTo });
    setOpen(false);
    haptic.success();
    toast("Renewed licence added. Your page shows the new date.", { tone: "ok" });
  };

  const Box = renewed || remote ? Card : Slip;
  // FSSAI applies to food shops, or a shop that gave a number (a kirana): salons, clinics and others never see it.
  if (remote && (!shop || (!number && !isFood(shop.kind)))) return null;
  return (
    <>
      <Box style={{ padding: 16, marginTop: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text weight={600}>FSSAI registration</Text>
          {renewed ? <Chip tone="ok">Valid</Chip> : remote ? null : <Chip tone="bad">Expires in 30 days</Chip>}
        </View>
        <Text size={14} style={{ marginTop: 4 }}>
          {number
            ? `No. ${number}${renewed ? `, valid till ${renewed.validTo}` : remote ? "" : ", valid till 26 Dec 2026"}. It shows on your shop page and bills.`
            : "No FSSAI number on your shop yet. Food shops add it to go live."}
        </Text>
        <Button
          tone={renewed || remote ? "out" : "signal"}
          size="sm"
          style={{ marginTop: 12 }}
          onPress={() => {
            setFile(null);
            setFileError(null);
            setValidTo("");
            setTried(false);
            setOpen(true);
          }}
        >
          {renewed ? "Replace certificate" : "Upload renewed certificate"}
        </Button>
        <Sheet open={open} onClose={() => setOpen(false)} label="Upload renewed FSSAI certificate" title="Renewed FSSAI certificate">
          <View style={{ gap: 12 }}>
            <Card onPress={() => void choose()} role="button" style={{ padding: 16, flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Icon name={file ? "doc" : "upload"} size={22} />
              <Text style={{ flex: 1 }}>{file ? `${file.name}, ${mb(file.size)}` : "Choose a photo or PDF, up to 5 MB"}</Text>
              {file ? <Chip tone="ok">Added</Chip> : null}
            </Card>
            {fileError ? <ErrorText>{fileError}</ErrorText> : null}
            <Field
              label="Valid till (month/year)"
              value={validTo}
              onChangeText={setValidTo}
              placeholder="12/2031"
              keyboardType="numbers-and-punctuation"
              returnKeyType="done"
              onSubmitEditing={() => void save()}
              error={tried ? validProblem : null}
            />
            <Button size="lg" full busy={busy} onPress={() => void save()} haptic="none">
              Add certificate
            </Button>
          </View>
        </Sheet>
      </Box>
      <Note style={{ marginTop: 12 }}>If it expires, your shop page shows &quot;FSSAI renewal pending&quot; until you upload the new one. Orders keep working.</Note>
    </>
  );
}
