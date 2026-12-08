import * as d3 from "d3";

export type NodeKind = "Trial" | "Condition" | "Intervention" | "Sponsor" | "Country";

export interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  kind: NodeKind;
  label: string;
  sub?: string;
}

export interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  type: string;
}

export const KIND_COLORS: Record<NodeKind, string> = {
  Trial: "#4f7df3",
  Condition: "#2fa36b",
  Intervention: "#e8912d",
  Sponsor: "#8b5cf6",
  Country: "#94a3b8",
};

export interface GraphCallbacks {
  onSelect: (node: GraphNode) => void;
}

/**
 * Force-directed graph rendered with D3. Nodes are draggable, the canvas
 * zooms, and clicking a node reports it to the app for the detail panel.
 */
export class ForceGraph {
  private svg: d3.Selection<SVGSVGElement, unknown, null, undefined>;
  private g: d3.Selection<SVGGElement, unknown, null, undefined>;
  private simulation: d3.Simulation<GraphNode, GraphLink>;
  private linkSel: d3.Selection<SVGLineElement, GraphLink, SVGGElement, unknown> | null = null;
  private nodeSel: d3.Selection<SVGGElement, GraphNode, SVGGElement, unknown> | null = null;
  private labelSel: d3.Selection<SVGTextElement, GraphNode, SVGGElement, unknown> | null = null;

  constructor(svgEl: SVGSVGElement, private callbacks: GraphCallbacks) {
    const svg = d3.select(svgEl);
    this.svg = svg;
    const width = svgEl.clientWidth || 800;
    const height = 560;
    svg.attr("viewBox", `0 0 ${width} ${height}`).attr("height", height);

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on("zoom", (event) => {
        this.g.attr("transform", event.transform.toString());
      });
    svg.call(zoom);

    this.g = svg.append("g");

    this.simulation = d3
      .forceSimulation<GraphNode, GraphLink>()
      .force("link", d3.forceLink<GraphNode, GraphLink>().id((d) => d.id).distance(90).strength(0.7))
      .force("charge", d3.forceManyBody().strength(-260))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collide", d3.forceCollide().radius((d) => this.radius(d as GraphNode) + 6))
      .on("tick", () => this.ticked());
  }

  private radius(d: GraphNode): number {
    return d.kind === "Trial" ? 7 : d.kind === "Condition" ? 13 : 9;
  }

  private ticked(): void {
    this.linkSel
      ?.attr("x1", (d) => (d.source as GraphNode).x ?? 0)
      .attr("y1", (d) => (d.source as GraphNode).y ?? 0)
      .attr("x2", (d) => (d.target as GraphNode).x ?? 0)
      .attr("y2", (d) => (d.target as GraphNode).y ?? 0);
    this.nodeSel?.attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    this.labelSel
      ?.attr("x", (d) => (d.x ?? 0) + this.radius(d) + 4)
      .attr("y", (d) => (d.y ?? 0) + 4);
  }

  render(nodes: GraphNode[], links: GraphLink[]): void {
    const linkKey = (l: GraphLink) =>
      `${typeof l.source === "string" ? l.source : (l.source as GraphNode).id}|${l.type}|${typeof l.target === "string" ? l.target : (l.target as GraphNode).id}`;

    this.linkSel = this.g
      .selectAll<SVGLineElement, GraphLink>("line.link")
      .data(links, linkKey)
      .join("line")
      .attr("class", "link")
      .attr("stroke", "#c3ccd9")
      .attr("stroke-width", 1.2);

    const nodeGroups = this.g
      .selectAll<SVGGElement, GraphNode>("g.node")
      .data(nodes, (d) => d.id)
      .join("g")
      .attr("class", "node")
      .style("cursor", "pointer")
      .call(
        d3
          .drag<SVGGElement, GraphNode>()
          .on("start", (event, d) => {
            if (!event.active) this.simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on("drag", (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on("end", (event, d) => {
            if (!event.active) this.simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      )
      .on("click", (_event, d) => this.callbacks.onSelect(d));

    nodeGroups
      .selectAll("circle")
      .data((d) => [d])
      .join("circle")
      .attr("r", (d) => this.radius(d))
      .attr("fill", (d) => KIND_COLORS[d.kind])
      .attr("stroke", "#fff")
      .attr("stroke-width", 1.5);

    nodeGroups
      .selectAll("title")
      .data((d) => [d])
      .join("title")
      .text((d) => `${d.kind}: ${d.label}${d.sub ? ` — ${d.sub}` : ""}`);

    this.nodeSel = nodeGroups;

    this.labelSel = this.g
      .selectAll<SVGTextElement, GraphNode>("text.nodelabel")
      .data(nodes, (d) => d.id)
      .join("text")
      .attr("class", "nodelabel")
      .attr("font-size", (d) => (d.kind === "Trial" ? 10 : 11))
      .attr("fill", "#334155")
      .text((d) =>
        d.kind === "Trial"
          ? d.id
          : d.label.length > 26
            ? d.label.slice(0, 25) + "…"
            : d.label
      );

    this.simulation.nodes(nodes);
    (this.simulation.force("link") as d3.ForceLink<GraphNode, GraphLink>).links(links);
    this.simulation.alpha(1).restart();
  }
}
