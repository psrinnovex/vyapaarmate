-- Plan coupons the team makes on the console (the coupons table in the platform's log). A code used
-- on a plan payment is kept on its order; each business can use a code once, counted here when the
-- payment goes through or the free days start.
ALTER TABLE vm.billing_order ADD COLUMN coupon text;

CREATE TABLE vm.coupon_use (
  code             text        NOT NULL,
  shop_id          text        NOT NULL,
  billing_order_id text,
  at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code, shop_id)
);
ALTER TABLE vm.coupon_use ENABLE ROW LEVEL SECURITY;
