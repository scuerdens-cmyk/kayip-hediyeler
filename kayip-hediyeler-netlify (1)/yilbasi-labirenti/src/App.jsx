import React, { useEffect, useMemo, useState } from "react";
import { supabase, isConfigured } from "./supabase";
import { Gift, Snowflake, Star, Trophy, LogOut, Dice5, Map, ScrollText, RefreshCw } from "lucide-react";

const EMOJI = ["🎄","🎅","🧝","🦌","⛄","🧑‍🎄","🔔","🧦","🍪","✨","🎁","🌟"];
const eventText = {
  "Noel Baba'ya yardım ettin!": "🎅 Noel Baba'ya yardım ettin!",
  "Gizli hediye buldun!": "🎁 Gizli hediye buldun!",
  "Kar fırtınasına yakalandın!": "❄️ Kar fırtınasına yakalandın!",
  "Kutup yıldızını buldun!": "⭐ Kutup yıldızını buldun!",
  "Elf gizli geçidi gösterdi!": "🧝 Elf gizli geçidi gösterdi!",
  "Sıcak kurabiye buldun!": "🍪 Sıcak kurabiye buldun!"
};
const eventEffect = {
  "Noel Baba'ya yardım ettin!": "+15 puan",
  "Gizli hediye buldun!": "+25 puan",
  "Kar fırtınasına yakalandın!": "-5 puan",
  "Kutup yıldızını buldun!": "+30 puan",
  "Elf gizli geçidi gösterdi!": "5 kare ileri",
  "Sıcak kurabiye buldun!": "+5 puan"
};

function Board({ players, me }) {
  const cells = Array.from({length:100}, (_,i) => { const row = Math.floor(i/10); const col = i%10; return row%2===0 ? row*10+col+1 : row*10+(10-col); });
  return <div className="board-wrap"><div className="board">
    {cells.map(n => {
      const occupants = players.filter(p => p.position === n);
      const isMe = me?.position === n;
      return <div key={n} className={`cell ${n===100?"finish":n%10===0?"milestone":""} ${isMe?"mine":""}`}>
        <span className="cell-num">{n}</span>
        {n===1 && <span className="cell-mark">🏁</span>}
        {n===100 && <span className="cell-mark">🏆</span>}
        {occupants.length>0 && <div className="tokens">{occupants.slice(0,4).map(p=><span title={p.username} key={p.id}>{p.avatar || "🎄"}</span>)}{occupants.length>4&&<small>+{occupants.length-4}</small>}</div>}
      </div>;
    })}
  </div><p className="board-hint">Yol 1. kareden başlar ve zikzak şeklinde 100. karede sona erer. Oyuncu simgeleri bulundukları karede görünür.</p></div>;
}

export default function App() {
  const [session,setSession] = useState(null);
  const [profile,setProfile] = useState(null);
  const [players,setPlayers] = useState([]);
  const [history,setHistory] = useState([]);
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [username,setUsername] = useState("");
  const [mode,setMode] = useState("login");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [lastResult,setLastResult] = useState(null);
  const [tab,setTab] = useState("maze");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  async function loadGame() {
    if (!session?.user) return;
    const [p,l] = await Promise.all([
      supabase.from("players").select("*").order("position",{ascending:false}),
      supabase.from("roll_history").select("id,username,roll,event_name,points_delta,from_position,to_position,created_at").order("created_at",{ascending:false}).limit(12)
    ]);
    if (p.error) setNotice(p.error.message);
    else {
      setPlayers(p.data || []);
      setProfile((p.data || []).find(x=>x.user_id===session.user.id) || null);
    }
    if (!l.error) setHistory(l.data || []);
  }

  useEffect(() => { loadGame(); }, [session]);

  useEffect(() => {
    if (!supabase || !session) return;
    const channel = supabase.channel("live-game")
      .on("postgres_changes",{event:"*",schema:"public",table:"players"},loadGame)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"roll_history"},loadGame)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [session]);

  async function authenticate(e) {
    e.preventDefault(); setBusy(true); setNotice("");
    try {
      if (mode==="signup") {
        const {data,error} = await supabase.auth.signUp({
          email: email.trim(), password,
          options:{data:{username:username.trim()}}
        });
        if (error) throw error;
        if (!data.session) setNotice("Kayıt alındı. E-posta doğrulaması açıksa gelen kutunu kontrol et; doğruladıktan sonra giriş yap.");
        else setNotice("Hoş geldin! Oyuna katıldın.");
      } else {
        const {error} = await supabase.auth.signInWithPassword({email:email.trim(),password});
        if (error) throw error;
      }
    } catch(err) { setNotice(err.message || "Bir hata oluştu."); }
    finally { setBusy(false); }
  }

  async function roll() {
    if (!profile || busy) return;
    setBusy(true); setNotice(""); setLastResult(null);
    const {data,error} = await supabase.rpc("roll_dice");
    if (error) setNotice(error.message);
    else {
      setLastResult(data);
      setNotice(data.message || "Zarın atıldı!");
      await loadGame();
    }
    setBusy(false);
  }

  async function logout() { await supabase.auth.signOut(); setProfile(null); setPlayers([]); }

  const leaderboard = useMemo(()=>[...players].sort((a,b)=>b.points-a.points || b.position-a.position),[players]);
  const todayTR = new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const alreadyRolled = profile?.last_roll_date === todayTR;
  const finished = profile?.position >= 100;

  if (!isConfigured) return <div className="setup-screen"><div className="auth-card"><div className="brand-icon">🎄</div><p className="eyebrow">KURULUM GEREKİYOR</p><h1>Kayıp Hediyeler</h1><p className="muted">Önce Supabase projesini oluşturup SQL kurulumunu çalıştır. Ardından Netlify ortam değişkenlerine <b>VITE_SUPABASE_URL</b> ve <b>VITE_SUPABASE_ANON_KEY</b> değerlerini ekle.</p><div className="setup-note">Kurulum adımları, indirilebilir proje klasöründeki README dosyasında.</div></div></div>;

  if (!session) return <main className="auth-screen"><div className="snow snow-a">✦</div><div className="auth-card">
    <div className="brand-icon">🎁</div><p className="eyebrow">KUZEY KUTBU'NA HOŞ GELDİN</p><h1>Kayıp Hediyeler</h1><p className="muted">100 karelik büyülü yılbaşı labirentinde macera seni bekliyor.</p>
    <form onSubmit={authenticate} className="auth-form">
      {mode==="signup" && <label>Oyuncu adı<input value={username} onChange={e=>setUsername(e.target.value)} minLength="3" maxLength="18" required placeholder="Örn. KarPerisi"/></label>}
      <label>E-posta<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="ornek@mail.com"/></label>
      <label>Şifre<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength="6" required placeholder="En az 6 karakter"/></label>
      <button className="primary-btn" disabled={busy}>{busy?"Bekle...":mode==="signup"?"Maceraya Katıl":"Giriş Yap"}</button>
    </form>
    <button className="text-btn" onClick={()=>setMode(mode==="signup"?"login":"signup")}>{mode==="signup"?"Zaten hesabın var mı? Giriş yap":"Hesabın yok mu? Kayıt ol"}</button>
    {notice && <div className="notice">{notice}</div>}
    <p className="tiny">Oyuncu adı diğer oyunculara görünür. E-posta adresin gösterilmez.</p>
  </div></main>;

  return <main className="app-shell">
    <header className="topbar"><div className="brand"><span>🎄</span><div><b>Kayıp Hediyeler</b><small>Yılbaşı Labirenti</small></div></div><div className="user-area"><span className="user-chip">{profile?.avatar||"🎅"} {profile?.username||"Oyuncu"}</span><button className="icon-btn" onClick={logout} title="Çıkış yap"><LogOut size={18}/></button></div></header>
    <section className="hero"><div><p className="eyebrow">KUZEY KUTBU'NDA MACERA BAŞLADI</p><h1>Hediyeleri bul,<br/><em>labirentten çık!</em></h1><p>Her gün zarını at, sürprizleri keşfet ve 100. kareye ulaş.</p></div><div className="hero-art">❄️<span>🎁</span>🌲</div></section>
    <section className="stats">
      <div className="stat"><span>📍 Konumun</span><b>{profile?.position||1}<small> / 100</small></b></div>
      <div className="stat"><span>⭐ Puanın</span><b>{profile?.points||0}</b></div>
      <div className="stat"><span>🎲 Günlük zar</span><b>{alreadyRolled?"Kullanıldı":"Hazır"}</b></div>
    </section>
    <nav className="tabs"><button className={tab==="maze"?"active":""} onClick={()=>setTab("maze")}><Map size={16}/> Labirent</button><button className={tab==="rank"?"active":""} onClick={()=>setTab("rank")}><Trophy size={16}/> Sıralama</button><button className={tab==="events"?"active":""} onClick={()=>setTab("events")}><ScrollText size={16}/> Son olaylar</button></nav>
    {tab==="maze" && <section className="content-grid">
      <div className="panel maze-panel"><div className="panel-title"><div><p className="eyebrow">ORTAK OYUN ALANI</p><h2>Kar Labirenti</h2></div><span className="live"><i/> CANLI</span></div><Board players={players} me={profile}/></div>
      <aside className="side-column">
        <div className="panel dice-panel"><p className="eyebrow">BUGÜNKÜ HAMLE</p><h2>Zarını at!</h2><div className="dice-face">{lastResult?.roll ?? "?"}</div><p className="muted">{finished?"Labirenti tamamladın!":alreadyRolled?"Bugünkü zar hakkını kullandın. Yarın tekrar gel!":"0–9 arasında şansını dene."}</p><button className="primary-btn roll-btn" disabled={busy||alreadyRolled||finished||!profile} onClick={roll}><Dice5 size={19}/>{busy?"Zar atılıyor...":alreadyRolled?"Yarın tekrar dene":finished?"Tamamlandı":"ZAR AT"}</button>{lastResult && <div className="result-card"><b>{lastResult.event_name?eventText[lastResult.event_name]||lastResult.event_name:`🎲 ${lastResult.roll} geldi!`}</b><span>{lastResult.message}</span><strong>{lastResult.points_delta>0?"+":""}{lastResult.points_delta} puan</strong></div>}</div>
        <div className="panel rules"><h3><Snowflake size={17}/> Nasıl oynanır?</h3><ul><li>Günde bir kez 0–9 arası zar at.</li><li>1–9 gelirse o kadar kare ilerle.</li><li>0 gelirse özel olay kartı açılır.</li><li>Elf geçidi seni 5 kare ileri taşır.</li><li>100. kareye ulaş ve finali tamamla!</li></ul></div>
      </aside>
    </section>}
    {tab==="rank" && <section className="panel list-panel"><div className="panel-title"><div><p className="eyebrow">KİM ÖNDE?</p><h2>Oyuncu sıralaması</h2></div><button className="refresh" onClick={loadGame}><RefreshCw size={16}/> Yenile</button></div>{leaderboard.length===0?<p className="muted">Henüz oyuncu yok.</p>:leaderboard.map((p,i)=><div className={`rank-row ${p.user_id===session.user.id?"self":""}`} key={p.id}><b className="rank-no">{i+1}</b><span className="rank-avatar">{p.avatar||EMOJI[i%EMOJI.length]}</span><span className="rank-name">{p.username}{p.position>=100&&" 🏆"}</span><span className="rank-position">{p.position}/100</span><b className="rank-points">{p.points} puan</b></div>)}</section>}
    {tab==="events" && <section className="panel list-panel"><div className="panel-title"><div><p className="eyebrow">LABİRENTTE NELER OLUYOR?</p><h2>Son olaylar</h2></div></div>{history.length===0?<p className="muted">Henüz zar atılmadı. İlk maceracı sen ol!</p>:history.map(h=><div className="history-row" key={h.id}><span>🎲</span><div><b>{h.username}</b><p>{h.event_name?eventText[h.event_name]||h.event_name:`${h.roll} attı`} · {h.from_position} → {h.to_position}</p></div><strong className={h.points_delta>=0?"positive":"negative"}>{h.points_delta>0?"+":""}{h.points_delta} puan</strong></div>)}</section>}
    {notice && <div className="toast">{notice}</div>}
    <footer>❄️ Her gün yeni bir macera. İyi şanslar! <span>© Kayıp Hediyeler</span></footer>
  </main>;
}