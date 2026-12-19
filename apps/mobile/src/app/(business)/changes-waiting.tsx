import { View } from "react-native";
import { time } from "@shared/sync/format";
import { Button, Chip, Muted, Panel, Row, Screen, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { refresh, useClock, useSnapshot } from "@/sync";
import { changeWords, sentToday } from "@/screens/business/orders";
import { TitleHead } from "@/screens/business/forms";
import { useOfflineSince } from "@/screens/business/live-alerts";

/**
 * BA06 Changes waiting: what this phone did while offline, kept here and sent by itself when the
 * internet is back (the sync client's queue), and what it already sent today. Try sending now
 * asks the server at once.
 */
export default function ChangesWaiting() {
  const { world, pending, recent, status, device } = useSnapshot();
  const since = useOfflineSince();
  const now = useClock(30_000);
  const sent = sentToday(recent, device, now);

  const retry = async () => {
    await refresh();
    toast(status === "offline" ? "Still no internet. The changes stay saved here." : "Sending now", { tone: "info" });
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        pending.length ? (
          <Button size="lg" tone="ink" full onPress={retry} testID="retry">
            Try sending now
          </Button>
        ) : undefined
      }
    >
      <TitleHead title="Changes waiting" back={routes.business.counter} />
      <View style={{ flexDirection: "row", marginTop: 8 }}>
        {status === "offline" ? (
          <Chip tone="wait" icon="wifioff">{since ? `No internet since ${time(since)}` : "No internet"}</Chip>
        ) : status === "live" ? (
          <Chip tone="ok" icon="check">Online</Chip>
        ) : (
          <Chip tone="wait">Sending now</Chip>
        )}
      </View>
      <Text size={17} style={{ marginTop: 12 }}>
        These are saved on this phone and go out by themselves when the internet is back. Keep working.
      </Text>
      <Text size={17} weight={600} style={{ marginTop: 16 }}>
        Waiting to send
      </Text>
      {pending.map((m, i) => (
        <Row key={m.id} title={<Text weight={600}>{changeWords(m, world)}</Text>} sub={time(m.at)} right={<Chip tone="wait">Waiting</Chip>} divider={i < pending.length - 1} />
      ))}
      {!pending.length && (
        <Muted size={15} style={{ marginTop: 8 }}>
          Nothing waiting. Every change has reached the server.
        </Muted>
      )}
      <Text size={17} weight={600} style={{ marginTop: 24 }}>
        Sent earlier today
      </Text>
      {sent.slice(0, 20).map((e, i) => (
        <Row key={e.id} title={e.summary} sub={`Sent ${time(e.at)}`} right={<Chip tone="ok">Sent</Chip>} divider={i < Math.min(sent.length, 20) - 1} />
      ))}
      {!sent.length && (
        <Muted size={15} style={{ marginTop: 8 }}>
          Nothing sent from this phone yet today
        </Muted>
      )}
      <Panel style={{ padding: 16, marginTop: 20 }}>
        <Text size={15} lh={1.45}>
          If another device changed the same thing while you were offline, the server checks each change in turn and tells you if one of yours can&apos;t be saved
        </Text>
      </Panel>
    </Screen>
  );
}
