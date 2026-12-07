import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, color, ErrorText, haptic, Icon, Muted, Photo, Screen, Sheet, Text, toast } from "@/ui";
import { pickDocument, pickPhoto, SYNC_MODE, uploadMedia, type Picked } from "@/sync";
import { routes } from "@/routes";
import { DockButton, Note, TitleHead } from "@/screens/business/forms";
import { docProblem, docRows, mb, type DocFile, type DocRow } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { goStep, joinStore, useJoin } from "@/screens/business/join/store";

type Source = "camera" | "library" | "file";

/** How big a picked file is (PDFs are checked against the 5 MB limit; photos are shrunk anyway). */
async function sizeOf(file: Picked) {
  try {
    return (await (await fetch(file.uri)).blob()).size;
  } catch {
    return 0;
  }
}

/**
 * B06 Documents: each one is picked (a photo, or a PDF), previewed, replaced or removed. With real
 * data it goes to private storage at once (purpose "document", labelled pan, bank, fssai, gst or
 * clinic); the team opens it from there while checking the shop.
 */
export default function RegisterDocuments() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [choose, setChoose] = useState<DocRow | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!loaded) return <JoinLoading />;

  const rows = docRows(d);
  const setError = (key: string, message: string | null) => setErrors((e) => ({ ...e, [key]: message }));

  const take = async (row: DocRow, source: Source) => {
    setChoose(null);
    // Let the sheet close first: iOS can't open the picker over a closing sheet.
    await new Promise((resolve) => setTimeout(resolve, 350));
    let file: Picked | null = null;
    try {
      file = source === "file" ? await pickDocument() : await pickPhoto(source);
    } catch (error) {
      setError(row.key, error instanceof Error ? error.message : "That didn't work. Try again.");
      return;
    }
    if (!file) return;
    const size = file.type === "application/pdf" ? await sizeOf(file) : 0;
    const bad = docProblem({ name: file.name, type: file.type, size });
    setError(row.key, bad);
    if (bad) {
      haptic.error();
      return;
    }
    setBusy(row.key);
    let ref: string | undefined;
    if (SYNC_MODE === "remote") {
      try {
        ref = (await uploadMedia(file, { purpose: "document", label: row.key, shopId: joinStore.get().shopId })).ref;
      } catch (error) {
        setBusy(null);
        haptic.error();
        setError(row.key, error instanceof Error ? error.message : "The upload failed. Try again.");
        return;
      }
    }
    const doc: DocFile = { name: file.name, size, type: file.type, uri: file.uri, at: Date.now(), ref };
    joinStore.set((cur) => ({ docs: { ...cur.docs, [row.key]: doc } }));
    setBusy(null);
    haptic.success();
    toast(`${file.name} added`, { tone: "ok" });
  };

  const remove = (key: string) => {
    const before = d.docs[key];
    joinStore.set((cur) => ({ docs: { ...cur.docs, [key]: null } }));
    setPreview(null);
    toast("Document removed", { action: { label: "Undo", onPress: () => joinStore.set((cur) => ({ docs: { ...cur.docs, [key]: before } })) } });
  };

  const submit = () => {
    const next: Record<string, string | null> = {};
    let missing = false;
    for (const r of rows) {
      const gone = r.needed && !d.docs[r.key];
      next[r.key] = gone ? `Add your ${r.title} to continue.` : null;
      missing = missing || gone;
    }
    setErrors(next);
    if (missing) {
      haptic.error();
      return;
    }
    goStep(routes.business.join.plan);
  };

  const shown = preview ? rows.find((r) => r.key === preview) : null;
  const shownDoc = preview ? d.docs[preview] : null;

  return (
    <Screen pad={[48, 18, 0]} dock={<DockButton onPress={submit}>Continue</DockButton>}>
      <TitleHead title="Documents" back={routes.business.join.bank} step={6} />
      <Muted size={14} style={{ marginTop: 8 }}>
        Photos or PDFs, up to 5 MB each
      </Muted>
      {rows.map((r) => {
        const doc = d.docs[r.key];
        return (
          <View key={r.key} style={{ marginTop: 8 }}>
            <Card
              onPress={doc ? () => setPreview(r.key) : undefined}
              role="button"
              accessibilityLabel={doc ? `Preview ${r.title}` : undefined}
              style={{ paddingVertical: 12, paddingHorizontal: 14, flexDirection: "row", gap: 12, alignItems: "center", borderColor: errors[r.key] ? color.alert : color.rule }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: color.counter, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {doc?.uri && doc.type.startsWith("image/") ? <Photo value={doc.uri} alt="" style={{ width: 40, height: 40 }} fallback={<Icon name="doc" size={20} />} /> : <Icon name="doc" size={20} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text size={15} weight={600} lh={1.35}>
                  {r.title}
                </Text>
                <Muted size={14} lh={1.35} numberOfLines={doc ? 1 : 2}>
                  {doc ? `${doc.name}, ${mb(doc.size)}` : r.skip ?? r.sub}
                </Muted>
              </View>
              {doc ? (
                <Chip tone="ok" icon="check">
                  Added
                </Chip>
              ) : r.skip ? (
                <Chip>Skipped</Chip>
              ) : (
                <Button tone="out" size="sm" icon="upload" busy={busy === r.key} onPress={() => setChoose(r)} accessibilityLabel={`Add ${r.title}`}>
                  Add
                </Button>
              )}
            </Card>
            {errors[r.key] ? <ErrorText style={{ marginTop: 4 }}>{errors[r.key]}</ErrorText> : null}
          </View>
        );
      })}
      <Note tone="pending" style={{ marginTop: 16 }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Icon name="shield" size={18} color="#5C3D00" style={{ marginTop: 2 }} />
          <Text size={14} lh={1.5} color="#5C3D00" style={{ flex: 1 }}>
            <Text weight={600}>Never upload Aadhaar.</Text> We don&apos;t need it, and we delete any we receive.
          </Text>
        </View>
      </Note>

      <Sheet open={!!choose} onClose={() => setChoose(null)} label={choose ? `Add ${choose.title}` : "Add a document"} title={choose ? `Add ${choose.title}` : undefined}>
        {choose && (
          <View style={{ gap: 8 }}>
            <Button tone="out" full icon="image" onPress={() => void take(choose, "camera")}>
              Take a photo
            </Button>
            <Button tone="out" full icon="upload" onPress={() => void take(choose, "library")}>
              Choose a photo
            </Button>
            <Button tone="out" full icon="doc" onPress={() => void take(choose, "file")}>
              Choose a PDF
            </Button>
            <Button tone="ghost" full onPress={() => setChoose(null)}>
              Cancel
            </Button>
          </View>
        )}
      </Sheet>

      <Sheet open={!!preview} onClose={() => setPreview(null)} label={shown ? `${shown.title} preview` : "Preview"} title={shown?.title}>
        {shown && shownDoc && (
          <>
            <Muted size={14} style={{ marginTop: -8 }}>
              {`${shownDoc.name}, ${mb(shownDoc.size)}`}
            </Muted>
            <View style={{ marginTop: 12 }}>
              {shownDoc.demo ? (
                <DemoPicture title={shown.title} />
              ) : shownDoc.type.startsWith("image/") && shownDoc.uri ? (
                <Photo value={shownDoc.uri} alt={`${shown.title} you added`} ratio={4 / 3} fit="contain" radius={10} fallback={<PdfPanel label="Picture on this phone is gone; it stays uploaded" />} />
              ) : (
                <PdfPanel label="PDF document" />
              )}
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              <Button tone="out" icon="refresh" style={{ flex: 1 }} full onPress={() => {
                  setPreview(null);
                  setTimeout(() => setChoose(shown), 350);
                }}>
                Replace
              </Button>
              <Button tone="out" icon="trash" style={{ flex: 1 }} full onPress={() => remove(shown.key)}>
                Remove
              </Button>
            </View>
            <Button tone="ghost" full style={{ marginTop: 8 }} onPress={() => setPreview(null)}>
              Close
            </Button>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

function PdfPanel({ label }: { label: string }) {
  return (
    <View style={{ padding: 16, borderRadius: 10, backgroundColor: color.counter, flexDirection: "row", gap: 12, alignItems: "center" }}>
      <Icon name="doc" size={28} />
      <Text style={{ flex: 1 }}>{label}</Text>
    </View>
  );
}

/** The demo's sample documents: a drawn card, labelled as a sample. */
function DemoPicture({ title }: { title: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${title}, sample picture`} style={{ padding: 16, borderRadius: 10, backgroundColor: color.counter }}>
      <View style={{ padding: 20, borderRadius: 12 - 4, backgroundColor: color.paper, borderWidth: 1, borderColor: color.rule, gap: 16 }}>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <View style={{ width: 64, height: 80, borderRadius: 6, backgroundColor: color.rule }} />
          <View style={{ flex: 1, gap: 12, paddingTop: 4 }}>
            <View style={{ height: 12, width: "90%", borderRadius: 6, backgroundColor: "#C4CBC1" }} />
            <View style={{ height: 8, width: "70%", borderRadius: 4, backgroundColor: color.rule }} />
            <View style={{ height: 8, width: "80%", borderRadius: 4, backgroundColor: color.rule }} />
          </View>
        </View>
        <Muted size={14}>{`${title}, sample (demo)`}</Muted>
      </View>
    </View>
  );
}
