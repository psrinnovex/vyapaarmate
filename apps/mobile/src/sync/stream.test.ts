import { createSseParser, kickStreams, openXhrStream } from "./stream";

describe("createSseParser", () => {
  it("reads events, data and comments", () => {
    const parse = createSseParser();
    expect(parse('retry: 3000\n\nevent: ready\ndata: {"shops":["s_sai"]}\n\n: keep-alive\n\nevent: head\ndata: {"shopId":"s_sai","seq":4}\n\n')).toEqual([
      { event: "ready", data: '{"shops":["s_sai"]}' },
      { event: "head", data: '{"shopId":"s_sai","seq":4}' },
    ]);
  });

  it("joins a message split across chunks, even mid-line", () => {
    const parse = createSseParser();
    expect(parse("event: he")).toEqual([]);
    expect(parse('ad\ndata: {"shopId":"s_a",')).toEqual([]);
    expect(parse('"seq":9}\n')).toEqual([]);
    expect(parse("\n")).toEqual([{ event: "head", data: '{"shopId":"s_a","seq":9}' }]);
  });

  it("handles CRLF line ends and multi-line data", () => {
    const parse = createSseParser();
    expect(parse("data: one\r\ndata: two\r\n\r\n")).toEqual([{ event: "message", data: "one\ntwo" }]);
  });
});

class FakeXhr {
  static all: FakeXhr[] = [];
  readyState = 0;
  status = 0;
  responseText = "";
  headers: Record<string, string> = {};
  aborted = false;
  url = "";
  onprogress: (() => void) | null = null;
  onreadystatechange: (() => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  constructor() {
    FakeXhr.all.push(this);
  }
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader(key: string, value: string) {
    this.headers[key] = value;
  }
  send() {
    this.readyState = 1;
  }
  abort() {
    this.aborted = true;
  }
  push(text: string) {
    this.status = 200;
    this.readyState = 3;
    this.responseText += text;
    this.onprogress?.();
  }
  end(status = 200) {
    this.status = status;
    this.readyState = 4;
    this.onload?.();
  }
  fail() {
    this.readyState = 4;
    this.onerror?.();
  }
}

describe("openXhrStream", () => {
  const opened: { close(): void }[] = [];
  beforeEach(() => {
    jest.useFakeTimers();
    FakeXhr.all = [];
  });
  afterEach(() => {
    opened.splice(0).forEach((s) => s.close());
    jest.useRealTimers();
  });

  const handlers = () => ({ onHead: jest.fn(), onOpen: jest.fn(), onError: jest.fn() });
  const open = (h: ReturnType<typeof handlers>, poll = jest.fn()) => {
    const stream = openXhrStream("https://api/x/stream?shops=s_a", h, { headers: () => ({ Authorization: "Bearer t" }), poll, xhr: () => new FakeXhr() as unknown as XMLHttpRequest });
    opened.push(stream);
    return stream;
  };

  it("sends the bearer token and reports ready and heads", () => {
    const h = handlers();
    const stream = open(h);
    const xhr = FakeXhr.all[0];
    expect(xhr.headers.Authorization).toBe("Bearer t");
    xhr.push("retry: 3000\n\nevent: ready\ndata: {}\n\n");
    expect(h.onOpen).toHaveBeenCalledTimes(1);
    xhr.push('event: head\ndata: {"shopId":"s_a","seq":7}\n\n');
    expect(h.onHead).toHaveBeenCalledWith("s_a", 7);
    stream.close();
    expect(xhr.aborted).toBe(true);
  });

  it("skips an update that a screen fails on, reports it and keeps reading", () => {
    const failures: unknown[] = [];
    const h = { ...handlers(), onHead: jest.fn(() => {
      throw new TypeError("Cannot read property 'seq' of undefined");
    }) };
    const stream = openXhrStream("https://api/x/stream?shops=s_a", h, { xhr: () => new FakeXhr() as unknown as XMLHttpRequest, onHandlerError: (error) => void failures.push(error) });
    opened.push(stream);
    const xhr = FakeXhr.all[0];
    expect(() => xhr.push('event: ready\ndata: {}\n\nevent: head\ndata: {"shopId":"s_a","seq":1}\n\nevent: head\ndata: {"shopId":"s_a","seq":2}\n\n')).not.toThrow();
    expect(h.onOpen).toHaveBeenCalledTimes(1);
    expect(h.onHead).toHaveBeenCalledTimes(2);
    expect(failures).toHaveLength(2);
  });

  it("reconnects straight away when the server ends the stream", () => {
    const h = handlers();
    open(h);
    FakeXhr.all[0].push("event: ready\ndata: {}\n\n");
    FakeXhr.all[0].end(200);
    expect(h.onError).not.toHaveBeenCalled();
    jest.advanceTimersByTime(300);
    expect(FakeXhr.all).toHaveLength(2);
  });

  it("backs off after errors and polls until a stream works again", () => {
    const h = handlers();
    const poll = jest.fn();
    open(h, poll);
    FakeXhr.all[0].fail();
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(poll).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1_000);
    expect(FakeXhr.all).toHaveLength(2);
    FakeXhr.all[1].fail();
    jest.advanceTimersByTime(1_999);
    expect(FakeXhr.all).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(FakeXhr.all).toHaveLength(3);
    jest.advanceTimersByTime(2_000); // 5 s since the first failure: polled again
    expect(poll).toHaveBeenCalledTimes(2);
    FakeXhr.all[2].push("event: ready\ndata: {}\n\n");
    const polls = poll.mock.calls.length;
    jest.advanceTimersByTime(20_000);
    expect(poll.mock.calls.length).toBe(polls);
  });

  it("treats a stream that never says ready as stuck", () => {
    const h = handlers();
    open(h);
    jest.advanceTimersByTime(12_000);
    expect(FakeXhr.all[0].aborted).toBe(true);
    expect(h.onError).toHaveBeenCalledTimes(1);
  });

  it("reconnects at once when the app comes back, if the stream isn't working", () => {
    const h = handlers();
    open(h);
    FakeXhr.all[0].fail();
    kickStreams();
    expect(FakeXhr.all).toHaveLength(2);
    FakeXhr.all[1].push("event: ready\ndata: {}\n\n");
    kickStreams();
    expect(FakeXhr.all).toHaveLength(2);
  });

  it("stops for good when closed", () => {
    const h = handlers();
    const stream = open(h);
    FakeXhr.all[0].fail();
    stream.close();
    jest.advanceTimersByTime(60_000);
    expect(FakeXhr.all).toHaveLength(1);
  });
});
