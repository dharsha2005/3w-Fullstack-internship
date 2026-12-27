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
  const [user, setUser] = useState(session()?.username),
    [mode, setMode] = useState(""),
    [filter, setFilter] = useState("latest");
  const [rows, setRows] = useState([]),
    [next, setNext] = useState(null),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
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
  // Merge live changes and page results by ID so simultaneous events cannot duplicate cards.
  function merge(items) {
    setRows((old) => {
      const map = new Map(old.map((x) => [x._id, x]));
      for (const p of items) {
        if (
          (filter === "mine" && p.author !== user) ||
          (filter === "liked" && !p.likes.includes(user))
        )
          map.delete(p._id);
        else map.set(p._id, p);
      }
      const metric =
        filter === "likes"
          ? "likeCount"
          : filter === "comments"
            ? "commentCount"
            : null;
      return [...map.values()].sort(
        (a, b) =>
          (metric && b[metric] - a[metric]) || b._id.localeCompare(a._id),
      );
    });
  }
  async function load(cursor) {
    const ticket = ++version.current;
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ sort: filter });
    if (filter === "mine") params.set("author", user);
    if (filter === "liked") params.set("liked", user);
    if (cursor) params.set("before", cursor);
    try {
      const data = await api("/posts?" + params);
      if (ticket === version.current) {
        merge(data.items);
        setNext(data.next);
      }
    } catch {
      if (ticket === version.current) setFailed(true);
    } finally {
      if (ticket === version.current) setLoading(false);
    }
  }
  useEffect(() => {
    setRows([]);
    setNext(null);
    load();
    const stream = new EventSource(base + "/events");
    stream.onmessage = (e) => merge([JSON.parse(e.data)]);
    let disconnected = false;
    stream.onerror = () => {
      disconnected = true;
    };
    stream.onopen = () => {
      if (disconnected) {
        disconnected = false;
        load();
      }
    };
    return () => {
      stream.close();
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
        <div className="title">
          <h1>Social feed</h1>
          <small>
            <Globe2 size={16} /> Everyone
          </small>
        </div>
        <Composer
          {...{ user, guard, notify }}
          onPost={(p) => {
            setFilter("latest");
            merge([p]);
            notify("Post published");
          }}
        />
        <nav>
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
        {rows.map((p) => (
          <Post
            key={p._id}
            post={p}
            {...{ user, guard, notify }}
            update={(p) => merge([p])}
          />
        ))}
        {loading ? (
          <div className="status">Loading posts…</div>
        ) : failed ? (
          <section className="card status">
            Couldn’t load posts.{" "}
            <button className="link" onClick={() => load(next)}>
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
            <button className="more" onClick={() => load(next)}>
              Load more <ChevronDown />
            </button>
          )
        )}
      </main>
      <footer>
        <button
          onClick={() => {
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
