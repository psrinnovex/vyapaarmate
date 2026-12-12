import { test } from "node:test";
import assert from "node:assert/strict";
import { hoursText, rangesOf, timeOf } from "./hours";

test("reads the hours shops already have", () => {
  assert.equal(timeOf("6:30 am"), "06:30");
  assert.equal(timeOf("10 pm"), "22:00");
  assert.equal(timeOf("12 noon"), "12:00");
  assert.equal(timeOf("12 midnight"), "00:00");
  assert.equal(timeOf("8:00 pm"), "20:00");
  assert.equal(timeOf("later"), "");
  assert.deepEqual(rangesOf("6:30 to 11:30 am, 5:30 to 10 pm"), [
    ["06:30", "11:30"],
    ["17:30", "22:00"]
  ]);
  assert.deepEqual(rangesOf("6:30 am to 12 noon"), [["06:30", "12:00"]]);
  assert.deepEqual(rangesOf("6:30 am to 10:30 pm, every day"), [["06:30", "22:30"]]);
  // "11 to 2 pm" is a lunch shift: the start is before noon
  assert.deepEqual(rangesOf("11 to 2 pm"), [["11:00", "14:00"]]);
  assert.deepEqual(rangesOf(""), []);
});

test("writes picked times the way customers read them", () => {
  assert.equal(hoursText([["06:30", "11:30"]]), "6:30 am to 11:30 am");
  assert.equal(hoursText([["06:30", "11:30"], ["17:30", "22:00"]]), "6:30 am to 11:30 am, 5:30 pm to 10:00 pm");
  assert.equal(hoursText([["06:30", "12:00"]]), "6:30 am to 12:00 pm");
  assert.equal(hoursText([["06:30", ""]]), "");
});
