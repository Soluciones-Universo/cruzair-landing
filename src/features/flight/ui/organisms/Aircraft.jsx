import { useEffect, useRef } from "react";
export function Aircraft({ reduced }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    if (reduced) return;
    host.classList.remove("static");
    function fallback() {
      if (!controller.signal.aborted) host.classList.add("static");
    }
    const controller = new AbortController();
    let cleanup;
    const assets = [
      "cruzair.webp",
      "cruzair-logo.webp",
      "cruzair-mark.png",
    ].map(async (name) => {
      const image = new Image();
      image.src = "/" + name;
      await image.decode();
      return image;
    });
    Promise.all([import("../../adapters/flight"), ...assets])
      .then(async ([{ fly }, ...images]) => {
        if (!controller.signal.aborted) {
          cleanup = await fly(host, images, controller.signal);
          if (!cleanup) fallback();
        }
      })
      .catch((error) => {
        fallback();
        console.warn("Static flight fallback", error);
      });
    return () => {
      controller.abort();
      cleanup?.();
    };
  }, [reduced]);
  return (
    <div
      ref={ref}
      className={reduced ? "aircraft static" : "aircraft"}
      aria-hidden="true"
    >
      <div className="aircraft-light" />
      <div className="deck" />
    </div>
  );
}
