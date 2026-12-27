// Local play on this Mac. Only the game, its radio tracks and the map click are served.
const root = import.meta.dir + "/..", helper = Bun.env.CABIN_TOUCHPAD;
Bun.serve({hostname:"127.0.0.1", port: Number(Bun.env.CABIN_PORT ?? 8791), fetch(req, server) {
  const u=new URL(req.url);
  if(!["localhost","127.0.0.1"].includes(u.hostname)||!["HEAD","GET"].includes(req.method))return new Response("Forbidden",{status:403});
  if (u.pathname === "/controller/map") {
    const origin = req.headers.get("origin");
    if (!helper || req.method !== "GET" || req.headers.get("accept") !== "text/event-stream" ||
        (origin ? origin !== u.origin : req.headers.get("sec-fetch-site") !== "same-origin"))
      return new Response("Forbidden", {status:403});
    server.timeout(req, 0);
    const child = Bun.spawn([helper], { stdin: "ignore", stdout: "pipe", stderr: "inherit" });
    req.signal.addEventListener("abort", () => child.kill(), { once: true });
    return new Response(child.stdout, {headers:{"Content-Type":"text/event-stream","Cache-Control":"no-store"}});
  }
  const page=u.pathname==="/"||u.pathname==="/Cabin%20Racer.html";
  if(!page&&!/^\/radio\/[a-z0-9_-]+\.m4a$/i.test(u.pathname))return new Response("Not found",{status:404});
  const file=Bun.file(root+"/"+(page?"Cabin Racer.html":u.pathname.slice(1)));
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get("Range")||"");
  if(range&&!page) {
    const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),file.size-1):file.size-1;
    if(start>end)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+file.size}});
    return new Response(file.slice(start,end+1),{status:206,headers:{"Accept-Ranges":"bytes","Content-Range":"bytes "+start+"-"+end+"/"+file.size,"Content-Type":"audio/mp4"}});
  }
  return new Response(file,{headers:{"Accept-Ranges":"bytes","Cache-Control":"no-store","Content-Type":page?"text/html; charset=utf-8":"audio/mp4"}});
}});
