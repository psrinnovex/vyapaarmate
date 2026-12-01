import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { Field, SelectField, SwitchField } from "@/screens/join/parts/form";
import { FormBoard } from "./parts/settings-form";

/** B42 Ordering rules: saved with the bar; ready-in time and pause also change the live shop. */
export default function ScreenB42OrderingRules() {
  return (
    <FormBoard id="B42" sync="ordering">
    <PhoneScreen area="console" pad="48px 18px 0">
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Link
          aria-label="Back"
          style={{
            width: "44px",
            height: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginLeft: "-10px",
            color: "inherit",
          }}
          href="/console/more"
          transitionTypes={["nav-back"]}
        >
          <Icon name="back" size={22} />
        </Link>
        <p className="d" style={{ fontSize: "26px", flex: "1" }}>
          Ordering rules
        </p>
      </div>
      <p style={{ fontWeight: "700", marginTop: "10px" }}>Ways to order</p>
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          padding: "12px 0",
          borderBottom: "1px solid #dfe3dc",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Pickup</b>
        </span>
        <SwitchField name="pickup" defaultOn label="Pickup" />
      </div>
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          padding: "12px 0",
          borderBottom: "1px solid #dfe3dc",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Eat here</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Customer gives a table number
          </span>
        </span>
        <SwitchField name="eatHere" defaultOn label="Eat here" />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Delivery</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Not available yet
          </span>
        </span>
        <span className="chip">Later</span>
      </div>
      <p style={{ fontWeight: "700", marginTop: "14px" }}>Timing</p>
      <Field
        name="ready"
        label="Usual ready-in time"
        check="minutes"
        defaultValue="12"
        inputMode="numeric"
        transform="digits"
        maxLength={3}
        labelStyle={{ marginTop: "8px" }}
        style={{ height: "44px", gap: "8px" }}
        post={<span className="muted">minutes</span>}
        hint="Customers see this on your page and in their WhatsApp update."
      />
      <div
        style={{
          display: "flex",
          gap: "12px",
          alignItems: "center",
          padding: "12px 0",
          borderBottom: "1px solid #dfe3dc",
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Accept orders by itself</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            When you&apos;re busy, every order still rings
          </span>
        </span>
        <SwitchField name="acceptOrdersByItself" label="Accept orders by itself" />
      </div>
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Take orders for later today</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Up to 3 hours ahead
          </span>
        </span>
        <SwitchField name="takeOrdersForLater" defaultOn label="Take orders for later today" />
      </div>
      <p style={{ fontWeight: "700", marginTop: "14px" }}>Cancelling</p>
      <SelectField
        name="cancel"
        label="Customers can cancel"
        defaultValue="Until you accept the order"
        options={["Until you accept the order", "Within 2 minutes of ordering", "Never: they call the shop"]}
        labelStyle={{ marginTop: "8px" }}
        style={{ height: "44px", gap: "8px" }}
      />
      <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
        <span style={{ flex: "1", fontSize: "16px", lineHeight: "1.35" }}>
          <b style={{ fontWeight: "600" }}>Pause new orders</b>
          <br />
          <span className="muted" style={{ fontSize: "14px" }}>
            Turn on when the kitchen is full
          </span>
        </span>
        <SwitchField name="pause" label="Pause new orders" />
      </div>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "Ordering rules";
