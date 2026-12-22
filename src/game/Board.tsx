import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { ladder } from "./market";
import { useGame } from "./store";

const W = 1024, H = 692;

/** The chalkboard by your desk. It shows the spot ladder: what you'd make at each price of a Crown. */
export function Board() {
  const day = useGame((s) => s.day);
  const spot = useGame((s) => s.progress.spot);
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return { canvas, texture };
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    let stale = false;
    const draw = () => {
      if (stale) return;
      const c = canvas.getContext("2d")!;
      c.fillStyle = "#2e3440";
      c.fillRect(0, 0, W, H);
      c.textBaseline = "middle";
      if (!day) {
        c.fillStyle = "#efddb0";
        c.textAlign = "center";
        c.font = '700 84px "Almendra", serif';
        c.fillText(`Spot today: ${spot}`, W / 2, H / 2 - 50);
        c.fillStyle = "#a9b4c2";
        c.font = '400 50px "Alegreya Sans", sans-serif';
        c.fillText("Dinar for one Crown", W / 2, H / 2 + 45);
      } else {
        const now = day.phase === "night" || day.phase === "verdict" ? spot + day.move : spot;
        c.font = '700 50px "Almendra", serif';
        c.fillStyle = "#efddb0";
        c.textAlign = "left";
        c.fillText("If a Crown costs", 60, 58);
        c.textAlign = "right";
        c.fillText("you make", W - 60, 58);
        ladder(day.book, spot).forEach((row, i) => {
          const y = 140 + i * 78;
          if (row.spot === now) {
            c.fillStyle = "#a8283a";
            c.fillRect(30, y - 37, W - 60, 74);
          }
          c.font = `${row.spot === now ? 700 : 400} 56px "Alegreya Sans", sans-serif`;
          c.fillStyle = "#f4efe4";
          c.textAlign = "left";
          c.fillText(String(row.spot), 60, y);
          c.fillStyle = row.spot === now ? "#fff8e6" : row.profit > 0 ? "#f6d667" : row.profit < 0 ? "#f2938c" : "#a9b4c2";
          c.textAlign = "right";
          c.fillText(signed(row.profit), W - 60, y);
        });
      }
      texture.needsUpdate = true;
    };
    draw();
    void document.fonts?.ready.then(draw);
    return () => { stale = true; };
  }, [canvas, texture, day, spot]);

  return (
    <mesh position={[-7.262, 1.75, 0]} rotation-y={Math.PI / 2}>
      <planeGeometry args={[2.17, 1.466]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");
