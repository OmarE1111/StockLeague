// Reusable SVG line chart used by the portfolio value chart and the stock price chart.
// Drawn by hand with SVG elements, so no chart library is needed.
const SVG_NS = "http://www.w3.org/2000/svg";
const PAD = { top: 16, right: 12, bottom: 28, left: 84 };
const UP_COLOR = "#22c55e";
const DOWN_COLOR = "#ef4444";

const tooltipMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// "2026-12-11" to a local Date. new Date("2026-12-11") would be UTC midnight,
// which shows as the previous day in US time zones.
function toLocalDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function shortDate(isoDate) {
  return toLocalDate(isoDate).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function longDate(isoDate) {
  return toLocalDate(isoDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function svgElement(tag, attributes) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

function svgText(text, attributes) {
  const element = svgElement("text", attributes);
  element.textContent = text;
  return element;
}

// Whole dollars on the axis, unless the range is small enough that cents matter.
function axisFormatter(min, max) {
  let digits = 0;
  if (max - min < 20) {
    digits = 2;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

// Draws points ({ date, value }, oldest first) into the given SVG, sized to wrap.
// Green if the period ended up, red if down. Hovering shows the nearest day's value.
// Returns { first, last, change, changePercent }, or null when there are no points.
export function renderLineChart({ svg, wrap, tooltip, points, height }) {
  const width = wrap.clientWidth;
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  tooltip.classList.add("hidden");
  svg.onmousemove = null;
  svg.onmouseleave = null;

  if (points.length === 0) {
    return null;
  }

  const first = points[0].value;
  const last = points[points.length - 1].value;
  const change = last - first;

  let lineColor = UP_COLOR;
  if (change < 0) {
    lineColor = DOWN_COLOR;
  }

  let min = Math.min(...points.map((point) => point.value));
  let max = Math.max(...points.map((point) => point.value));
  if (max - min < max * 0.002) {
    const pad = Math.max(max * 0.01, 0.5);
    min = min - pad;
    max = max + pad;
  }

  const plotLeft = PAD.left;
  const plotRight = width - PAD.right;
  const plotTop = PAD.top;
  const plotBottom = height - PAD.bottom;

    // Converts a point's position and value into pixel coordinates.
  function xAt(index) {
    if (points.length === 1) {
      return (plotLeft + plotRight) / 2;
    }
    return plotLeft + (index / (points.length - 1)) * (plotRight - plotLeft);
  }

  function yAt(value) {
    return plotBottom - ((value - min) / (max - min)) * (plotBottom - plotTop);
  }

  const axisMoney = axisFormatter(min, max);
  for (const value of [max, (min + max) / 2, min]) {
    const y = yAt(value);
    svg.append(
      svgElement("line", { x1: plotLeft, x2: plotRight, y1: y, y2: y, stroke: "#2c313c", "stroke-width": 1 }),
      svgText(axisMoney.format(value), { x: plotLeft - 10, y: y + 4, "text-anchor": "end", fill: "#9aa0ab", "font-size": 12 })
    );
  }

  svg.append(
    svgText(shortDate(points[0].date), { x: plotLeft, y: height - 6, fill: "#9aa0ab", "font-size": 12 }),
    svgText(shortDate(points[points.length - 1].date), {
      x: plotRight,
      y: height - 6,
      "text-anchor": "end",
      fill: "#9aa0ab",
      "font-size": 12,
    })
  );

  const coords = points.map((point, index) => `${xAt(index)},${yAt(point.value)}`);
  if (points.length > 1) {
    const area = `${plotLeft},${plotBottom} ${coords.join(" ")} ${plotRight},${plotBottom}`;
    svg.append(
      svgElement("polygon", { points: area, fill: lineColor, "fill-opacity": 0.1 }),
      svgElement("polyline", {
        points: coords.join(" "),
        fill: "none",
        stroke: lineColor,
        "stroke-width": 2.5,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      })
    );
  }

  const marker = svgElement("circle", { r: 5, fill: lineColor, cx: xAt(points.length - 1), cy: yAt(last) });
  const guide = svgElement("line", { y1: plotTop, y2: plotBottom, stroke: "#9aa0ab", "stroke-dasharray": "3 3", opacity: 0 });
  svg.append(guide, marker);

  svg.onmousemove = (event) => {
    const box = svg.getBoundingClientRect();
    const x = event.clientX - box.left;
    let index = 0;
    if (points.length > 1) {
      index = Math.round(((x - plotLeft) / (plotRight - plotLeft)) * (points.length - 1));
      index = Math.max(0, Math.min(points.length - 1, index));
    }
    const px = xAt(index);
    marker.setAttribute("cx", px);
    marker.setAttribute("cy", yAt(points[index].value));
    guide.setAttribute("x1", px);
    guide.setAttribute("x2", px);
    guide.setAttribute("opacity", 1);
    tooltip.textContent = `${longDate(points[index].date)} · ${tooltipMoney.format(points[index].value)}`;
    tooltip.style.left = `${Math.max(90, Math.min(width - 90, px))}px`;
    tooltip.classList.remove("hidden");
  };

  svg.onmouseleave = () => {
    marker.setAttribute("cx", xAt(points.length - 1));
    marker.setAttribute("cy", yAt(last));
    guide.setAttribute("opacity", 0);
    tooltip.classList.add("hidden");
  };

  let changePercent = 0;
  if (first > 0) {
    changePercent = (change / first) * 100;
  }
  return { first, last, change, changePercent };
}
