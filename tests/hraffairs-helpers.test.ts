import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateInclusiveDays,
  formatDisplayDate,
  getActiveContractEndDate,
  isDateExpired,
  parseDateToYmd,
} from "../src/lib/hraffairs/helpers";

test("parseDateToYmd parses ISO, DD/MM/YYYY, DD-MMM-YYYY, and rejects invalid dates", () => {
  assert.equal(parseDateToYmd("2027-01-30"), "2027-01-30");
  assert.equal(parseDateToYmd("30/01/2027"), "2027-01-30");
  assert.equal(parseDateToYmd("30-01-2027"), "2027-01-30");
  assert.equal(parseDateToYmd("30-JAN-2027"), "2027-01-30");
  assert.equal(parseDateToYmd("15 Feb 2027"), "2027-02-15");
  assert.equal(parseDateToYmd("5/March/2027"), "2027-03-05");
  assert.equal(parseDateToYmd("Feb 15, 2027"), "2027-02-15");
  assert.equal(parseDateToYmd("2027-02-31"), "");
  assert.equal(parseDateToYmd("31-FEB-2027"), "");
  assert.equal(parseDateToYmd(""), "");
});

test("formatDisplayDate outputs DD-MMM-YYYY uppercase format", () => {
  assert.equal(formatDisplayDate("2027-01-30"), "30-JAN-2027");
  assert.equal(formatDisplayDate("2027-02-05"), "05-FEB-2027");
  assert.equal(formatDisplayDate("30/03/2027"), "30-MAR-2027");
  assert.equal(formatDisplayDate("15 dec 2027"), "15-DEC-2027");
  assert.equal(formatDisplayDate(""), "");
  assert.equal(formatDisplayDate("Pending HR"), "Pending HR");
});

test("calculateInclusiveDays works with ISO, DD/MM/YYYY, and DD-MMM-YYYY", () => {
  assert.equal(calculateInclusiveDays("2027-01-30", "2027-03-30"), "60");
  assert.equal(calculateInclusiveDays("30-JAN-2027", "30-MAR-2027"), "60");
  assert.equal(calculateInclusiveDays("30/01/2027", "30/03/2027"), "60");
  assert.equal(calculateInclusiveDays("2027-02-10", "2027-02-10"), "1");
  assert.equal(calculateInclusiveDays("2027-03-30", "2027-01-30"), "");
});

test("getActiveContractEndDate returns canonical date only when not expired as per today", () => {
  const today = "2027-01-02";
  // Already expired -> leave empty so user writes it manually
  assert.equal(getActiveContractEndDate("2027-01-01", today), "");
  assert.equal(getActiveContractEndDate("31-DEC-2026", today), "");
  assert.equal(getActiveContractEndDate("15/06/2026", today), "");
  assert.equal(isDateExpired("2027-01-01", today), true);

  // Active today or future -> auto-fill
  assert.equal(getActiveContractEndDate("2027-01-02", today), "2027-01-02");
  assert.equal(getActiveContractEndDate("31-DEC-2027", today), "2027-12-31");
  assert.equal(getActiveContractEndDate("30/06/2027", today), "2027-06-30");
  assert.equal(isDateExpired("2027-01-02", today), false);
  assert.equal(isDateExpired("2027-12-31", today), false);

  // Blank or unparseable -> empty
  assert.equal(getActiveContractEndDate("", today), "");
  assert.equal(getActiveContractEndDate("N/A", today), "");
});
