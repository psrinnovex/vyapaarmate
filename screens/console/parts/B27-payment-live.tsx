"use client";

import Link from "@/ui/link";
import { useParams } from "next/navigation";
import { Icon, PhoneScreen, toast } from "@/ui/vm";
import { inr, time } from "@/features/sync/format";
import { syncMode } from "@/features/sync/runtime";
import { useLocal } from "./shop-ops-store";
import { OwnerSync, useShopData } from "./shop-ops";

export function PaymentLive() {
  return (
    <OwnerSync>
      <Payment />
    </OwnerSync>
  );
}

const UNDO_MS = 10 * 60_000;

function Payment() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id ?? "");
  const data = useShopData();
  const local = useLocal();
  const payment =
    data.payments.find((p) => p.id === id) ??
    (data.ready && !id.startsWith("p_") ? [...data.payments].filter((p) => p.method === "UPI" && p.status === "COMPLETED").sort((a, b) => b.at - a.at)[0] : undefined);
  const order = payment ? data.world.orders[payment.orderId] : undefined;
  const tap = order ? local.taps[order.id] : undefined;
  const upi = payment?.method === "UPI";
  const online = payment?.method === "ONLINE";

  const undo = () => {
    if (!payment) return;
    const at = tap?.at ?? payment.at;
    if (data.now - at > UNDO_MS) toast("It's been more than 10 minutes. Ask a manager to correct this payment.", { tone: "info" });
    else if (syncMode() === "remote") toast("A confirmed payment can't be undone here yet, write to us in Help and we correct it", { tone: "info", ms: 5000 });
    else toast("Demo: confirmed payments stay confirmed for now. Undo comes with live payments.", { tone: "info" });
  };

  const rows: [string, React.ReactNode][] = payment
    ? [
        [
          "Order",
          order ? (
            <Link style={{ fontWeight: "600" }} href={`/console/orders/${order.id}`} transitionTypes={["nav-forward"]}>
              #{order.token}
            </Link>
          ) : (
            `#${payment.token}`
          )
        ],
        ["To", upi ? data.shop.upi : online ? "Your payment account" : "Your cash drawer"],
        [
          upi ? "UPI reference" : "Reference",
          <span key="ref" className="num" style={{ fontSize: "16px" }}>
            {payment.ref}
          </span>
        ],
        ["Reached your bank", upi ? "Instantly, by UPI" : online ? "When your payment account settles it" : "Not by bank: cash at the counter"],
        ["How it was confirmed", tap ? "Received tap on this computer" : upi ? "Payment message from the customer's UPI app" : online ? "Automatically, by the payment gateway" : "Cash taken tap at the counter"],
        ...(payment.status === "REFUNDED" ? ([["Status", <span key="s" className="chip bad">Refunded</span>]] as [string, React.ReactNode][]) : [])
      ]
    : [];

  return (
    <PhoneScreen
      area="console"
      pad="48px 20px 0"
      bottom={
        <div style={{ display: "grid", gap: "8px" }}>
          <button className="btn out lg" style={{ width: "100%" }} type="button" onClick={undo} disabled={!payment}>
            Undo confirmation
          </button>
          <Link className="btn ghost sm" style={{ width: "100%" }} href="/console/help" transitionTypes={["nav-forward"]}>
            Report a problem
          </Link>
        </div>
      }
    >
      <div className="ops">
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Link
            aria-label="Back"
            style={{ width: "44px", height: "44px", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "-10px", color: "inherit" }}
            href="/console/money"
            transitionTypes={["nav-back"]}
          >
            <Icon name="back" size={22} />
          </Link>
          <h1 className="d" style={{ fontSize: "26px", flex: "1" }}>
            Payment
          </h1>
        </div>
        {!data.ready ? (
          <p className="muted" role="status">
            Getting the payment…
          </p>
        ) : !payment ? (
          <p style={{ marginTop: 8 }}>
            We couldn&apos;t find this payment. It may be from another day.{" "}
            <Link href="/console/money" transitionTypes={["nav-back"]}>
              Back to money
            </Link>
          </p>
        ) : (
          <>
            <div className="night" style={{ borderRadius: "16px", padding: "16px", marginTop: "8px" }}>
              <p style={{ fontSize: "14px", color: "#a6ada3" }}>
                {upi ? "UPI" : "Cash"} from {payment.payer}
              </p>
              <p className="num" style={{ fontSize: "48px", lineHeight: "1.05", color: "#1ec926" }}>
                {inr(payment.amount)}
              </p>
              <p style={{ fontSize: "14px" }}>{tap ? `Confirmed by ${tap.by}, ${time(tap.at)}` : upi ? `Paid by UPI, ${time(payment.at)}` : `Cash taken, ${time(payment.at)}`}</p>
            </div>
            <div style={{ marginTop: "14px", fontSize: "15px" }}>
              {rows.map(([k, v]) => (
                <p key={k} style={{ display: "flex", justifyContent: "space-between", gap: "12px", padding: "4px 0" }}>
                  <span className="muted">{k}</span>
                  <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{v}</span>
                </p>
              ))}
            </div>
            <div className="panel" style={{ padding: "14px 16px", marginTop: "14px", fontSize: "14px", lineHeight: "1.5" }}>
              Check the UPI reference in your bank app if you&apos;re unsure. Confirmed by mistake? Undo within 10 minutes; after that, a manager can.
            </div>
          </>
        )}
      </div>
    </PhoneScreen>
  );
}
