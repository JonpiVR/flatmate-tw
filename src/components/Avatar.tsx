export default function Avatar({ url, name, size = 40 }: { url: string | null | undefined; name: string; size?: number }) {
  const style = { width: size, height: size };
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      style={{ ...style, fontSize: size * 0.42 }}
      className="flex shrink-0 items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-800"
    >
      {initial}
    </span>
  );
}
