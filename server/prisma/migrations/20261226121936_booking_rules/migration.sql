CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_no_overlapping_active_dates"
  EXCLUDE USING gist (
    "vehicleId" WITH =,
    daterange("startDate", "endDate", '[]') WITH &&
  )
  WHERE ("status" IN ('PENDING', 'CONFIRMED', 'ACTIVE'));

ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_valid_date_range"
  CHECK ("endDate" >= "startDate");

ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_positive_amount"
  CHECK ("totalAmountPaise" > 0);

ALTER TABLE "Vehicle"
  ADD CONSTRAINT "vehicle_positive_price"
  CHECK ("pricePerDayPaise" > 0);