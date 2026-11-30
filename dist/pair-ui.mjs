import { TransportCell } from "./transport.mjs";
import { conditions, heldOut } from "./pair-conditions.mjs";
import { auditPair } from "./pair-audit.mjs";
const $ = (id) => document.getElementById(id);
const names = {
  clean: "정상 운반",
  slick: "저마찰",
  moderate: "중간 마찰",
  x34: "외력 +X 3.4 N",
  x38: "외력 +X 3.8 N",
  x40: "외력 +X 4.0 N",
  x42: "외력 +X 4.2 N",
  reverse: "외력 −X 3.8 N",
  lateral: "외력 +Y 4.2 N",
  downward: "외력 −Z 4.2 N",
  combined: "중간 마찰 · 외력 +X",
};
for (const [key, label] of Object.entries(names))
  $("condition").add(new Option(label, key));
for (const seed of heldOut) $("seed").add(new Option(seed, seed));
const params = new URLSearchParams(location.search);
const supplied = params.get("condition");
$("condition").value = Object.hasOwn(conditions, supplied) ? supplied : "x40";
const selectedSeed = Number(params.get("seed"));
if (heldOut.includes(selectedSeed)) $("seed").value = String(selectedSeed);
const stages = {
  slip_suspected: "미끄러짐 의심",
  lost: "물체 분리 감지",
  stop: "운반 정지",
  rest: "받침대로 이동",
  regrasp: "재집기 시도",
  regrasp_verified: "재집기 확인",
  inspect_tray: "배치 위치 관측",
  result: "최종 판정",
  drop: "평가상 낙하",
  time: "작업 시간",
};
const reasons = {
  placed: "배치 성공",
  regrasp_failed: "재집기 실패",
  rest_unverified: "받침대 위치 미확인",
  unrecoverable: "복구 불가",
  lost: "놓침 확인",
  outside_tray: "트레이 밖",
  wrong_tray: "다른 트레이",
  unverified: "배치 미확인",
  empty_grasp: "빈 집기",
  rest_unreachable: "받침대 접근 불가",
  hidden: "관측 불가",
  outside_workspace: "작업 범위 밖",
};
for (const [key, label] of Object.entries(stages)) {
  const row = $("stages").insertRow();
  row.insertCell().textContent = label;
  for (const side of ["off", "on"]) row.insertCell().id = side + "-" + key;
}
let cell, side, downloadURL;
const sec = (t) => t.toFixed(2) + "초";
function reset() {
  const key = $("condition").value,
    seed = $("seed").value,
    [mu, force] = conditions[key];
  $("inputs").textContent =
    "공통 조건 · seed " +
    seed +
    " · 빨강 → 중앙 트레이 · 마찰계수 " +
    mu +
    " · 월드 힘 [" +
    force.join(", ") +
    "] N" +
    (force.some(Boolean)
      ? " · 운반 시작 220 ms 후 28 ms 동안"
      : " · 외력 없음") +
    " · RGB-D 25 Hz";
  $("audit").textContent = "";
  for (const col of ["off", "on"]) $(col + "-frame").hidden = true;
  $("download").hidden = true;
  if (downloadURL) {
    URL.revokeObjectURL(downloadURL);
    downloadURL = null;
  }
  for (const id of Object.keys(stages))
    for (const col of ["off", "on"]) $(col + "-" + id).textContent = "대기";
  if (cell) {
    cell.setup(+seed, "pair-" + key, true);
    $("status").textContent = "실행 준비";
  }
}
function event(e) {
  if (!side || !Object.hasOwn(stages, e.event)) return;
  $("status").textContent =
    (side === "off" ? "복구 끔" : "복구 켬") +
    " · " +
    stages[e.event] +
    " · " +
    sec(e.t);
  const target = $(side + "-" + e.event);
  if (target.textContent === "—") target.textContent = sec(e.t);
}
function lock(disabled) {
  for (const id of ["run", "seed", "condition"]) $(id).disabled = disabled;
}
$("seed").onchange = $("condition").onchange = reset;
async function compare() {
  lock(true);
  try {
    reset();
    const seed = +$("seed").value,
      scenario = "pair-" + $("condition").value,
      runs = [];
    for (const col of ["off", "on"]) {
      side = col;
      for (const key of Object.keys(stages))
        $(col + "-" + key).textContent = "—";
      $("status").textContent =
        (col === "off" ? "1/2 · 복구 끔" : "2/2 · 복구 켬") +
        " · 라이브 실행 중";
      const r = await cell.run(seed, scenario, {
        single: true,
        monitor: col === "on",
      });
      runs.push(r);
      const frame = $(col + "-frame");
      frame.querySelector("img").src = cell.renderer.domElement.toDataURL(
        "image/jpeg",
        0.8,
      );
      frame.querySelector("figcaption").textContent =
        (col === "off" ? "복구 끔" : "복구 켬") + " · 종료 장면";
      frame.hidden = false;
      $(col + "-result").textContent = reasons[r.results.red] || r.results.red;
      $(col + "-drop").textContent = r.drops.red ? "낙하" : "없음";
      $(col + "-time").textContent = sec(r.duration_s);
    }
    const proof = auditPair(...runs);
    if (!proof.settings || !proof.exposure || !proof.observations)
      throw Error("두 실행의 입력 또는 개입 전 관측 불일치");
    $("audit").textContent =
      "두 실행 대조 완료 · 같은 초기 좌표·목표·외력 적용 횟수 · 판단이 갈리기 전 RGB-D 관측과 접촉 " +
      proof.count +
      "회 일치";
    $("audit").textContent +=
      " · 시작 XY [" +
      runs[0].input.initial
        .slice(0, 2)
        .map((v) => (v * 1000).toFixed(1))
        .join(", ") +
      "] mm · 외력 " +
      runs[0].input.forceSteps +
      "스텝씩";
    downloadURL = URL.createObjectURL(
      new Blob([JSON.stringify({ seed, scenario, proof, runs }, null, 2)], {
        type: "application/json",
      }),
    );
    const download = $("download");
    download.href = downloadURL;
    download.download = "reachbench-" + scenario + "-" + seed + ".json";
    download.hidden = false;
    const delta = runs[1].duration_s - runs[0].duration_s;
    $("status").textContent =
      "비교 완료 · 복구 켬 작업 시간 " + (delta >= 0 ? "+" : "") + sec(delta);
  } catch (e) {
    $("status").textContent = "비교 중단 · " + e.message;
  } finally {
    side = null;
    lock(false);
  }
}
try {
  cell = new TransportCell($("view"), event);
  await cell.load((msg) => ($("status").textContent = msg));
  cell.displayStride = 100;
  cell.controls.addEventListener("change", () =>
    cell.renderer.render(cell.scene, cell.camera),
  );
  reset();
  lock(false);
  $("run").onclick = compare;
} catch (e) {
  lock(true);
  $("status").textContent = "라이브 3D를 열 수 없습니다 · " + e.message;
}
