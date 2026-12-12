import Link from "next/link";
import { Icon, PhoneScreen } from "@/ui/vm";
import { Field } from "@/screens/join/parts/form";
import { HolidaysRow, HoursRow, PhotoTiles } from "./parts/profile";
import { ShopReach } from "./parts/shop-pin";
import { FormBoard, SaveButton } from "./parts/settings-form";
import { syncMode } from "@/features/sync/runtime";

/** The demo shop shows its sample hours; a real shop starts with none until the owner sets them. */
const sample = (text: string) => (syncMode() === "remote" ? "" : text);

/** B41 Shop profile and hours */
export default function ScreenB41ShopProfile() {
  return (
    <FormBoard id="B41" sync="profile" bar={false}>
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
          Shop profile
        </p>
        <SaveButton style={{ fontWeight: "600", color: "#06702a" }}>Save</SaveButton>
      </div>
      <PhotoTiles />
      <Field name="name" label="Shop name" check="name" placeholder="Sri Sai Tiffins" type="text" autoComplete="organization" labelStyle={{ marginTop: "12px" }} style={{ height: "44px", gap: "8px" }} />
      <Field name="local" label="Name in your language" placeholder="శ్రీ సాయి టిఫిన్స్" className="sign" labelStyle={{ marginTop: "10px" }} style={{ height: "44px", gap: "8px" }} />
      <Field name="address" label="Address" check="address" placeholder="Shop 4, MG Road, Benz Circle, Vijayawada" type="text" autoComplete="street-address" labelStyle={{ marginTop: "10px" }} style={{ height: "44px", gap: "8px" }} />
      <ShopReach />
      <p style={{ fontWeight: "600", marginTop: "14px" }}>Hours</p>
      <div style={{ marginTop: "6px" }}>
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
          <HoursRow name="hoursWeek" label="Mon to Sat" defaultValue={sample("6:30 to 11:30 am, 5:30 to 10 pm")} />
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
          <HoursRow name="hoursSun" label="Sunday" defaultValue={sample("6:30 am to 12 noon")} />
        </div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0", textDecoration: "none", color: "inherit" }}>
          <HolidaysRow />
        </div>
      </div>
    </PhoneScreen>
    </FormBoard>
  );
}

export const title = "Shop profile and hours";
