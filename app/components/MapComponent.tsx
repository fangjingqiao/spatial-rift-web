'use client';
import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle } from 'react-leaflet';
import { createClient } from '@supabase/supabase-js';
import L from 'leaflet'; // 1. 必须引入 Leaflet 的核心 L 对象
import 'leaflet/dist/leaflet.css';

// 初始化 Supabase 客户端
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// 2. 在组件外部定义一个纯 CSS 的“赛博定位图标”
// 这是一个不带图片、纯靠 CSS 霓虹发光和呼吸动画渲染的定位点
const cyberLocationIcon = L.divIcon({
  className: 'custom-cyber-icon', // 绑定一个自定义 CSS 类名
  html: `<div class="cyber-dot"><div class="pulse"></div></div>`, // 图标的 HTML 结构
  iconSize: [20, 20], // 图标大小
  iconAnchor: [10, 10], // 锚点设在中心
});

export default function MapComponent() {
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState('');

  // 核心逻辑：获取手机/浏览器原生 GPS 定位
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          setPosition([latitude, longitude]);
          fetchNearbyMessages(longitude, latitude);
        },
        (err) => {
          console.error("定位失败:", err);
          // 备用定位（防止崩掉）
          setPosition([31.2304, 121.4737]);
          fetchNearbyMessages(121.4737, 31.2304);
        },
        { enableHighAccuracy: true }
      );
    }
  }, []);

  // 实时监听新留言
  useEffect(() => {
    if (!position) return;
    const channel = supabase
      .channel('realtime-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, 
        () => fetchNearbyMessages(position[1], position[0])
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [position]);

  // 读取周边留言
  const fetchNearbyMessages = async (lng: number, lat: number) => {
    const { data, error } = await supabase.rpc('get_nearby_messages', {
      user_lng: lng,
      user_lat: lat,
      max_distance_meters: 1000 
    });
    if (!error && data) setMessages(data);
  };

  // 投射新留言
  const handleSendMessage = async () => {
    if (!inputText || !position) return;
    const [lat, lng] = position;
    const { error } = await supabase.rpc('insert_message_spatial', {
      content_text: inputText,
      lng: lng,
      lat: lat
    });
    if (!error) {
      setInputText('');
      fetchNearbyMessages(lng, lat);
    }
  };

  // 定位未完成显示加载动画
  if (!position) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-zinc-950 text-purple-400">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-purple-500 border-t-transparent"></div>
        <p className="mt-4 text-sm font-mono tracking-widest animate-pulse">捕获当前时空坐标...</p>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-full">
      {/* 3. 在这里加入“赛博定位点”和“陌生人留言标记”的 CSS 样式 */}
      <style>{`
        /* 用户本人的霓虹发光点 */
        .cyber-dot {
          width: 16px;
          height: 16px;
          background: #a855f7; /* 紫色核心 */
          border: 2px solid white;
          border-radius: 50%;
          box-shadow: 0 0 15px #a855f7, 0 0 5px white; /* 霓虹发光 */
          position: relative;
        }
        /* 呼吸脉冲效果 */
        .cyber-dot .pulse {
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          background: #a855f7;
          opacity: 0.6;
          animation: cyber-pulse 2s infinite;
        }
        @keyframes cyber-pulse {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(3.5); opacity: 0; }
        }

        /* 陌生人留言的标记点（改为纯 CSS 的青色标记） */
        .custom-message-icon {
          background: #22d3ee; /* 青色核心 */
          border: 2px solid #0891b2;
          border-radius: 50%;
          box-shadow: 0 0 10px #22d3ee;
        }
      `}</style>

      {/* 地图 */}
      <MapContainer center={position} zoom={15} zoomControl={false} className="h-full w-full">
        <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
        <Circle center={position} radius={1000} pathOptions={{ color: '#a855f7', fillColor: '#a855f7', fillOpacity: 0.05, weight: 1 }} />
        
        {/* 4. 修改这里：用户定位点使用自定义 CSS 图标 */}
        <Marker position={position} icon={cyberLocationIcon}></Marker>
        
        {/* 5. 修改这里：陌生人留言也使用轻量级 CSS 图标（也定义为 divIcon） */}
        {messages.map((msg) => (
          <Marker 
            key={msg.id} 
            position={[msg.lat, msg.lng]} 
            // 顺手定义一个标准的青色留言圆点图标
            icon={L.divIcon({ className: 'custom-message-icon', iconSize: [12, 12], iconAnchor: [6, 6] })}
          >
            <Popup closeButton={false} offset={[0, -5]}>
              <div className="font-sans text-sm font-medium text-zinc-950 p-1">
                💬 {msg.content}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* 发帖输入框 */}
      <div className="absolute bottom-8 left-1/2 z-[1000] w-[90%] -translate-x-1/2 rounded-2xl bg-zinc-900/80 p-4 border border-zinc-800 shadow-2xl backdrop-blur-lg md:w-1/3">
        <div className="flex gap-2">
          <input 
            type="text" 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="在当前坐标刻下你的情绪碎片..."
            className="flex-1 rounded-xl bg-zinc-800 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
          />
          <button onClick={handleSendMessage} className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-bold text-white hover:bg-purple-500 active:scale-95 transition-all">
            投射
          </button>
        </div>
      </div>
    </div>
  );
}