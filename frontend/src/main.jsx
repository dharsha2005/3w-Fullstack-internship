import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Orbit,
  Heart,
  MessageCircle,
  Globe2,
  ImagePlus,
  Smile,
  Send,
  UserRound,
  LogOut,
  Sun,
  Moon,
  X,
  Newspaper,
  ChevronDown,
  PenLine,
  Search,
} from "lucide-react";
import { api, base, session } from "./api";
import "@fontsource-variable/inter";
import "./style.css";

function Avatar({ name }) {
  return (
    <span
      className="avatar"
      style={{ "--h": name ? (name.charCodeAt(0) * 37) % 360 : 214 }}
    >
      {name ? name.slice(0, 1).toUpperCase() : <UserRound />}
    </span>
  );
}
function Modal({ close, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <button className="close" aria-label="Close" onClick={close}>
        <X />
      </button>
      {children}
    </dialog>
  );
}
function Auth({ mode, setMode, login }) {
  const signup = mode === "signup";
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [created, setCreated] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const data = await api(
        "/auth/" + mode,
        Object.fromEntries(new FormData(form)),
      );
      if (signup) {
        setCreated(true);
        setMode("login");
        form.elements.password.value = "";
      } else login(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal close={() => setMode("")}>
      <h2>{signup ? "Create account" : "Log in"}</h2>
      {created && !signup && <p>Account created. Log in to continue.</p>}
      <form className="auth" onSubmit={submit}>
        {signup && (
          <label>
            Username
            <input
              required
              name="username"
              autoComplete="username"
              maxLength={24}
            />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            placeholder="8 or more characters"
            autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : signup ? "Sign up" : "Log in"}
        </button>
      </form>
      <button
        className="link"
        disabled={busy}
        onClick={() => {
          setError("");
          setMode(signup ? "login" : "signup");
        }}
      >
        {signup ? "Already registered? Log in" : "New here? Create account"}
      </button>
    </Modal>
  );
}

function Composer({ user, guard, onPost, notify }) {
  const [text, setText] = useState(""),
    [image, setImage] = useState(""),
    [busy, setBusy] = useState(false),
    [emoji, toggle] = useState(false);
  const input = useRef();
  function choose(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 4194304) return notify("Choose a photo under 4 MB.");
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result);
    reader.onerror = () => notify("Cannot read this file.");
    reader.readAsDataURL(file);
  }
  async function publish() {
    if (!guard()) return;
    setBusy(true);
    try {
      onPost(await api("/posts", { text, image }));
      setText("");
      setImage("");
      toggle(false);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card composer" id="compose">
      <div className="row">
        <h2>Create post</h2>
        <small>
          <Globe2 size={15} /> Public
        </small>
      </div>
      <div className="write">
        <Avatar name={user} />
        <textarea
          disabled={busy}
          maxLength={2000}
          rows="2"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What’s on your mind?"
          aria-label="Post text"
        />
      </div>
      {image && (
        <div className="preview">
          <img src={image} alt="Upload preview" />
          <button
            aria-label="Remove photo"
            className="close"
            onClick={() => setImage("")}
          >
            <X />
          </button>
        </div>
      )}
      {emoji && (
        <div className="emojis">
          {["😊", "😂", "❤️", "🙌", "✨", "🔥", "🌿", "👏"].map((x) => (
            <button
              key={x}
              onClick={() => {
                if (text.length + x.length <= 2000) setText(text + x);
                toggle(false);
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="actions">
        <input
          hidden
          type="file"
          ref={input}
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
        />
        <button disabled={busy} onClick={() => input.current.click()}>
          <ImagePlus /> Photo
        </button>
        <button
          disabled={busy}
          aria-label="Emoji"
          onClick={() => toggle(!emoji)}
        >
          <Smile /> <span>Emoji</span>
        </button>
        {text.length > 1800 && <small>{text.length}/2000</small>}
        <button
          className="primary"
          disabled={busy || (!text.trim() && !image)}
          onClick={publish}
        >
          {busy ? "Posting…" : "Post"} <Send size={16} />
        </button>
      </div>
    </section>
  );
}

function age(value) {
  const mins = Math.floor((Date.now() - Date.parse(value)) / 60000);
  return mins < 1
    ? "Just now"
    : mins < 60
      ? mins + " min ago"
      : mins < 1440
        ? Math.floor(mins / 60) + " hr ago"
        : new Date(value).toLocaleDateString();
}
function Post({ post: p, user, guard, update, notify }) {
  const [open, setOpen] = useState(false),
    [who, setWho] = useState(false),
    [reply, setReply] = useState(""),
    [busy, setBusy] = useState(false);
  const liked = p.likes.includes(user),
    path = "/posts/" + p._id;
  async function act(comment) {
    if (!guard()) return;
    setBusy(true);
    try {
      update(
        comment
          ? await api(path + "/comments", { text: reply })
          : await api(path + "/like", { liked: !liked }, "PUT"),
      );
      if (comment) setReply("");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="card">
      <div className="identity">
        <Avatar name={p.author} />
        <div>
          <strong>{p.author}</strong>
          <small title={new Date(p.createdAt).toLocaleString()}>
            {age(p.createdAt)} · <Globe2 size={13} />
          </small>
        </div>
      </div>
      {p.text && (
        <p>
          {p.text
            .split(/(#[a-zA-Z0-9_]+)/)
            .map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s))}
        </p>
      )}
      {p.hasImage && (
        <img
          className="photo"
          loading="lazy"
          src={base + path + "/image"}
          alt={"Photo shared by " + p.author}
        />
      )}
      <div className="row counts">
        <button onClick={() => setWho(true)}>
          <i>
            <Heart size={12} fill="currentColor" />
          </i>
          {p.likes.length} {p.likes.length === 1 ? "like" : "likes"}
        </button>
        <button onClick={() => setOpen(!open)}>
          {p.comments.length} {p.comments.length === 1 ? "comment" : "comments"}
        </button>
      </div>
      <div className="engage">
        <button
          disabled={busy}
          aria-pressed={liked}
          className={liked ? "liked" : ""}
          onClick={() => act(false)}
        >
          <Heart fill={liked ? "currentColor" : "none"} />
          {liked ? "Liked" : "Like"}
        </button>
        <button onClick={() => setOpen(!open)}>
          <MessageCircle /> Comment
        </button>
      </div>
      {open && (
        <div className="thread">
          {p.comments.map((c, i) => (
            <p key={i}>
              <strong>{c.author}</strong> {c.text}
            </p>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(true);
            }}
          >
            <input
              aria-label="Comment"
              placeholder="Write a comment…"
              value={reply}
              maxLength={500}
              onChange={(e) => setReply(e.target.value)}
            />
            <button
              className="primary"
              aria-label="Send comment"
              disabled={busy || !reply.trim()}
            >
              <Send />
            </button>
          </form>
        </div>
      )}
      {who && (
        <Modal close={() => setWho(false)}>
          <h2>Liked by</h2>
          {p.likes.length ? (
            p.likes.map((name) => (
              <div className="identity person" key={name}>
                <Avatar name={name} />
                {name}
              </div>
            ))
          ) : (
            <p>No likes yet.</p>
          )}
        </Modal>
      )}
    </article>
  );
}
const filters = {
  latest: "All posts",
  likes: "Most liked",
  comments: "Most commented",
  mine: "My posts",
  liked: "Liked",
};
function App() {
  const [query, setQuery] = useState("");
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState(session()?.username),
    [mode, setMode] = useState(""),
    [filter, setFilter] = useState("latest");
  const [rows, setRows] = useState([]),
    [next, setNext] = useState(null),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const term = query.trim().toLowerCase();
  const matches = term
    ? rows.filter((post) =>
        [post.author, post.text].some((value) =>
          value?.toLowerCase().includes(term),
        ),
      )
    : rows;
  const [toast, message] = useState(""),
    [dark, setDark] = useState(localStorage.theme === "dark");
  const timer = useRef(),
    version = useRef(0);
  function notify(s) {
    message(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => message(""), 3500);
  }
  function guard() {
    if (!user) setMode("login");
    return !!user;
  }
  function login(data) {
    if (data) sessionStorage.setItem("orbit", JSON.stringify(data));
    else sessionStorage.removeItem("orbit");
    setUser(data?.username);
    setMode("");
    setQuery("");
    setFilter("latest");
  }
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const expire = () => {
      login(null);
      setMode("login");
    };
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  // Refresh the whole visible prefix so a change in rank cannot skip a card.
  const visible = useRef(8);
  const retrySize = useRef(8);
  const busy = useRef(false);
  const dirty = useRef(false);

  async function load(size = visible.current) {
    if (busy.current) {
      dirty.current = true;
      return;
    }
    busy.current = true;
    dirty.current = false;
    const ticket = ++version.current;
    retrySize.current = size;
    setLoading(true);
    const params = new URLSearchParams({ sort: filter });
    if (filter === "mine") params.set("author", user);
    if (filter === "liked") params.set("liked", user);
    try {
      const items = new Map();
      let next = null;
      for (let page = 0; page < Math.ceil(size / 64); page++) {
        params.set("limit", String(Math.min(64, size - page * 64)));
        if (next) params.set("before", next);
        const data = await api("/posts?" + params);
        if (ticket !== version.current) return;
        for (const post of data.items) items.set(post._id, post);
        next = data.next;
        if (!next) break;
      }
      if (ticket !== version.current) return;
      visible.current = size;
      setRows([...items.values()]);
      setNext(next);
      setFailed(false);
    } catch {
      if (ticket === version.current) setFailed(true);
    } finally {
      if (ticket === version.current) {
        busy.current = false;
        setLoading(false);
        if (dirty.current) load();
      }
    }
  }

  useEffect(() => {
    setConnected(false);
    setQuery("");
    visible.current = 8;
    busy.current = false;
    setRows([]);
    setNext(null);
    setFailed(false);
    load();
    const stream = new EventSource(base + "/events");
    let timerId;
    function refresh() {
      if (timerId) return;
      timerId = setTimeout(() => {
        timerId = null;
        load();
      }, 250);
    }
    stream.onmessage = refresh;
    stream.onopen = () => {
      setConnected(true);
      refresh();
    };
    stream.onerror = () => setConnected(false);
    // A different API instance may have received a write.
    const poll = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    return () => {
      stream.close();
      clearTimeout(timerId);
      clearInterval(poll);
      version.current++;
    };
  }, [filter, user]);
  return (
    <>
      <header>
        <div className="bar">
          <button
            className="brand"
            onClick={() => {
              setQuery("");
              setFilter("latest");
              window.scrollTo(0, 0);
            }}
          >
            <Orbit size={31} strokeWidth={2.4} />
            Orbit
          </button>
          <button
            className="theme"
            aria-label="Toggle theme"
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {user ? (
            <>
              <strong className="account">{user}</strong>
              <button
                aria-label="Log out"
                title="Log out"
                onClick={() => login(null)}
              >
                <LogOut />
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setMode("login")}>Log in</button>
              <button className="primary" onClick={() => setMode("signup")}>
                Sign up
              </button>
            </>
          )}
        </div>
      </header>
      <main>
        <section className="sky">
          <div className="signal">
            <span className={connected ? "connected" : ""} />
            {connected
              ? "Live feed"
              : failed
                ? "Offline"
                : loading
                  ? "Connecting…"
                  : "Periodic updates"}
          </div>
          <h1>Community feed</h1>
          <p>
            {user
              ? "Welcome back, " + user + "."
              : "Catch up with the community or share a moment."}
          </p>
          <svg aria-hidden="true" viewBox="0 0 260 180">
            <defs>
              <linearGradient id="planet" x2=".45" y2="1">
                <stop stopColor="#ffe6bc" />
                <stop offset=".6" stopColor="#ea826c" />
                <stop offset="1" stopColor="#a74c70" />
              </linearGradient>
            </defs>
            <g transform="rotate(-24 143 90)" fill="none" stroke="#e4d4ff">
              {[35, 56, 78].map((r) => (
                <ellipse
                  key={r}
                  cx="143"
                  cy="90"
                  rx={r * 2.45}
                  ry={r}
                  opacity=".48"
                />
              ))}
              <circle
                cx="143"
                cy="90"
                r="50"
                fill="url(#planet)"
                stroke="none"
              />
              <path d="M57 90a86 35 0 0 0 172 0" strokeWidth="2" />
              <circle cx="50" cy="49" r="5" fill="#e8d4ff" />
              <circle cx="196" cy="122" r="3" fill="white" />
            </g>
          </svg>
        </section>
        <Composer
          {...{ user, guard, notify }}
          onPost={(p) => {
            setQuery("");
            setFilter("latest");
            if (filter === "latest") load();
            notify("Post published");
          }}
        />
        <div className="feed-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search loaded posts or authors"
            aria-label="Search loaded posts or authors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {term && (
            <small role="status">
              {matches.length} of {rows.length}
            </small>
          )}
        </div>
        <nav aria-label="Feed filters">
          {Object.entries(filters).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => {
                if (!["mine", "liked"].includes(key) || guard()) setFilter(key);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        {term && !matches.length && !!rows.length && (
          <section className="card status">
            No matches in loaded posts.{" "}
            <button className="link" onClick={() => setQuery("")}>
              Clear search
            </button>
          </section>
        )}
        {matches.map((p) => (
          <Post
            key={p._id}
            post={p}
            {...{ user, guard, notify }}
            update={() => load()}
          />
        ))}
        {loading ? (
          <div role="status" className="card loading-posts">
            Loading posts…
          </div>
        ) : failed ? (
          <section className="card status">
            Couldn’t load posts.{" "}
            <button className="link" onClick={() => load(retrySize.current)}>
              Retry
            </button>
          </section>
        ) : !rows.length ? (
          <section className="card status">
            <Newspaper size={32} />
            <h2>
              {filter === "liked" ? "No liked posts yet" : "No posts yet"}
            </h2>
            {filter === "liked"
              ? "Like a post to find it here."
              : "Share a photo or write the first post above."}
          </section>
        ) : (
          next && (
            <button className="more" onClick={() => load(visible.current + 8)}>
              Load more <ChevronDown />
            </button>
          )
        )}
      </main>
      <footer>
        <button
          onClick={() => {
            setQuery("");
            setFilter("latest");
            window.scrollTo(0, 0);
          }}
        >
          <Newspaper /> Social
        </button>
        <button
          onClick={() => {
            window.scrollTo(0, 0);
            document.querySelector("textarea").focus();
          }}
        >
          <PenLine /> Create
        </button>
        <button
          onClick={() => {
            if (guard()) {
              setFilter("liked");
              window.scrollTo(0, 0);
            }
          }}
        >
          <Heart /> Liked
        </button>
      </footer>
      {mode && <Auth {...{ mode, setMode, login }} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
