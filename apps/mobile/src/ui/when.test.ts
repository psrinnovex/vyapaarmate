import { dateToDay, dateToTime, dayToDate, dayWords, hoursProblem, monthOf, monthText, monthWords, timeToDate } from "./when";

describe("what the pickers hand over", () => {
  it("moves a clock time between the picker and HH:MM", () => {
    const at = timeToDate("18:45");
    expect([at.getHours(), at.getMinutes()]).toEqual([18, 45]);
    expect(dateToTime(at)).toBe("18:45");
    expect(dateToTime(timeToDate(""))).toBe("09:00");
    expect(dateToTime(timeToDate("", "07:30"))).toBe("07:30");
  });

  it("moves a day between the picker and YYYY-MM-DD, whatever the phone's time zone", () => {
    const day = dayToDate("2026-12-24");
    expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2026, 11, 24, 12]);
    expect(dateToDay(day)).toBe("2026-12-24");
    expect(dateToDay(dayToDate("", "2027-01-05"))).toBe("2027-01-05");
    expect(dayWords("2026-12-24")).toBe("Thu, 24 Dec 2026");
    expect(dayWords("2027-01-01", true)).toBe("1 Jan");
    expect(dayWords("")).toBe("");
  });

  it("keeps a licence's expiry as month and year", () => {
    expect(monthText(3, 2028)).toBe("03/2028");
    expect(monthOf("Valid to 03/2028")).toEqual({ month: 3, year: 2028 });
    expect(monthOf("12/2031")).toEqual({ month: 12, year: 2031 });
    expect(monthOf("13/2031")).toBeNull();
    expect(monthOf("")).toBeNull();
    expect(monthWords("03/2028")).toBe("March 2028");
  });

  it("checks picked opening hours as the website does", () => {
    expect(hoursProblem([["", ""]])).toBe("Choose the opening and closing times");
    expect(hoursProblem([["", ""]], false)).toBeNull();
    expect(hoursProblem([["06:30", ""]])).toBe("Choose the closing time");
    expect(hoursProblem([["", "22:00"]])).toBe("Choose the opening time");
    expect(hoursProblem([["22:00", "06:30"]])).toBe("Closing time is after the opening time");
    expect(hoursProblem([["06:30", "11:30"]])).toBeNull();
    expect(hoursProblem([["06:30", "11:30"], ["17:30", ""]])).toBe("Choose both times after the break, or remove them");
    expect(hoursProblem([["06:30", "11:30"], ["10:00", "22:00"]])).toBe("The hours after the break start after the first closing time");
    expect(hoursProblem([["06:30", "11:30"], ["17:30", "22:00"]])).toBeNull();
  });
});
