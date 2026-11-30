import { TransportCell } from "./transport.mjs";
const $ = (s) => document.querySelector(s),
  status = $("#status"),
  button = $("#run"),
  log = $("#log");
const labels = {
  red: "빨강",
  green: "초록",
  blue: "파랑",
  observe: "카메라 관측",
  refresh: "하강 전 재관측",
  lift: "파지 확인",
  tracking: "운반 감시",
  slip_suspected: "미끄러짐 의심",
  lost: "물체를 놓침",
  unobservable: "관측 불가",
  stop: "운반 정지",
  rest: "받침대에 내려놓기",
  regrasp: "받침대에서 다시 집기",
  inspect_tray: "배치 확인",
  placed: "배치 확인 완료",
  hidden: "보류 · 계속 가려짐",
  revisit: "보류 물체 재확인",
  empty_grasp: "집기 실패",
  unrecoverable: "복구 불가",
  outside_workspace: "작업 범위 밖",
  rest_unreachable: "받침대 접근 불가",
  rest_unverified: "받침대 위치 미확인",
  regrasp_failed: "다시 집기 실패",
  wrong_tray: "다른 트레이",
  outside_tray: "트레이 밖",
  unverified: "배치 미확인",
};
try {
  const cell = new TransportCell($("#view"), (e) => {
    const line = document.createElement("div");
    line.textContent =
      e.t.toFixed(2) +
      "초 · " +
      labels[e.color] +
      " · " +
      (labels[e.event] || e.event);
    log.prepend(line);
    $("#" + e.color).textContent = labels[e.event] || e.event;
  });
  const ctx = $("#sensor").getContext("2d");
  cell.onSensor = ({ rgb, n, camera, estimate }) => {
    ctx.putImageData(
      new ImageData(new Uint8ClampedArray(rgb.buffer), n, n),
      0,
      0,
    );
    if (estimate) {
      const [x, y, r, b] = estimate.bbox;
      ctx.strokeStyle = "#ffdf55";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, r - x, b - y);
    }
    $("#camera").textContent =
      labels[cell.color] +
      " · " +
      cell.data.time.toFixed(2) +
      "초 · " +
      { front: "전면", back: "후면", observer: "운반 측면" }[camera] +
      " · " +
      (estimate ? "검출" : "관측 불가");
  };
  cell.onReading = (r, f) => {
    $("#reading").textContent =
      labels[cell.color] +
      " · " +
      cell.data.time.toFixed(2) +
      "초 · " +
      (labels[r.state] || r.state) +
      " · 상대 이동 " +
      (r.displacement === undefined
        ? "—"
        : (r.displacement * 1000).toFixed(1) + " mm") +
      " · 손가락 접촉 " +
      f +
      "/2";
  };
  await cell.load((msg) => (status.textContent = msg));
  cell.setup(41, "mixed", false);
  cell.controls.addEventListener("change", () =>
    cell.renderer.render(cell.scene, cell.camera),
  );
  button.disabled = false;
  status.textContent = "실행 준비";
  button.onclick = async () => {
    button.disabled = true;
    $("#scenario").disabled = true;
    log.replaceChildren();
    $("#reading").textContent = "집기 후 측정";
    for (const c of ["red", "green", "blue"]) $("#" + c).textContent = "대기";
    status.textContent = "라이브 물리 계산 중";
    try {
      const r = await cell.run(41, $("#scenario").value);
      status.textContent = Object.entries(r.results)
        .map(([c, v]) => labels[c] + " · " + (labels[v] || v))
        .join(" / ");
    } catch (error) {
      status.textContent = "실행 오류 · " + error.message;
    } finally {
      button.disabled = false;
      $("#scenario").disabled = false;
    }
  };
  if (new URLSearchParams(location.search).has("test"))
    window.transportCell = cell;
  if (new URLSearchParams(location.search).has("start")) button.click();
} catch (error) {
  status.textContent = "3D 실행 오류 · " + error.message;
}
