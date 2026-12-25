import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import Avatar from './Avatar';

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function ParticipantTile({
  participant,
  stream,
  isSelf,
  isVideoCall,
  isMuted,
  isCameraOff,
  mirrorSelf = true,
}) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
  }, [stream, isCameraOff]);

  const hasLiveVideo = Boolean(
    isVideoCall &&
      !isCameraOff &&
      stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  return (
    <div className="relative rounded-2xl overflow-hidden bg-[#0b1029] border border-[#E85D04]/35 shadow-xl flex items-center justify-center min-h-[190px] sm:min-h-[220px]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        className={`w-full h-full object-cover ${isSelf && mirrorSelf ? 'scale-x-[-1]' : ''} ${
          hasLiveVideo ? 'block' : 'hidden'
        }`}
      />

      {!hasLiveVideo && (
        <div className="flex flex-col items-center justify-center p-4 text-center">
          <Avatar
            name={participant.name}
            seed={participant.email}
            src={participant.avatar_url}
            size="lg"
            online
          />
          <p className="text-sm font-bold text-white mt-2.5">
            {participant.name}
            {isSelf ? ' (You)' : ''}
          </p>
          <p className="text-[11px] text-[#FFBA08] mt-0.5">
            {!stream && !isSelf ? 'Connecting...' : isVideoCall ? 'Camera off' : 'Audio connected'}
          </p>
        </div>
      )}

      {/* Bottom Name & Mic Badge */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
        <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-xs text-[11px] font-bold text-white truncate max-w-[80%]">
          {participant.name}
          {isSelf ? ' (You)' : ''}
        </span>

        {isSelf && isMuted && (
          <span className="p-1.5 rounded-full bg-[#D00000] text-white shadow-sm">
            <MicOff className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );
}

export default function GroupCallModal({
  groupCallSession,
  currentUser,
  localStream,
  remoteStreams,
  participants,
  isMuted,
  isCameraOff,
  cameraFacing = 'user',
  onJoin,
  onDismissIncoming,
  onLeave,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (groupCallSession?.status !== 'active') {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [groupCallSession?.status]);

  if (!groupCallSession) return null;

  const { status, groupName, callType, startedBy, notice } = groupCallSession;
  const isVideoCall = callType === 'video';
  const totalCount = 1 + participants.length;

  const gridClass =
    totalCount <= 1
      ? 'grid-cols-1 max-w-md mx-auto'
      : totalCount === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : totalCount <= 4
          ? 'grid-cols-2'
          : 'grid-cols-2 md:grid-cols-3';

  return (
    <div className="fixed inset-0 z-50 bg-[#03071E]/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-5">
      <div className="card-3d relative w-full max-w-5xl h-[88vh] max-h-[760px] rounded-3xl overflow-hidden bg-gradient-to-br from-[#03071E] via-[#1c0618] to-[#370617] border border-[#E85D04]/45 flex flex-col justify-between text-white">
        {/* Top Bar */}
        <div className="px-5 py-4 bg-black/45 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={groupName} isGroup size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold truncate">{groupName}</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#E85D04]/25 text-[#FFBA08] text-[10px] font-extrabold uppercase">
                  Group {isVideoCall ? 'Video' : 'Voice'}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#FFBA08]">
                {status === 'incoming' &&
                  `${startedBy?.name || 'Someone'} started a group ${isVideoCall ? 'video' : 'voice'} call`}
                {status === 'active' &&
                  `${totalCount} in call • ${formatDuration(elapsedSeconds)}`}
                {status === 'ended' && (notice || 'Group call ended')}
              </p>
            </div>
          </div>

          {status === 'ended' && (
            <button
              type="button"
              onClick={onDismissIncoming}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Center Area */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 flex items-center justify-center">
          {status === 'incoming' ? (
            <div className="flex flex-col items-center text-center px-6">
              <div className="p-2 rounded-full ring-4 ring-[#FFBA08]/60 animate-pulse">
                <Avatar name={groupName} isGroup size="xl" />
              </div>
              <h4 className="text-2xl font-extrabold mt-4">{groupName}</h4>
              <p className="text-sm text-[#FFBA08] font-semibold mt-1">
                {startedBy?.name} is inviting you to a Group {isVideoCall ? 'Video' : 'Voice'} Call
              </p>
            </div>
          ) : status === 'ended' ? (
            <div className="flex flex-col items-center text-center px-6">
              <Users className="w-14 h-14 text-[#FFBA08] mb-3 opacity-80" />
              <p className="text-lg font-bold">{notice || 'Group call ended'}</p>
            </div>
          ) : (
            <div className={`w-full h-full grid ${gridClass} gap-3 auto-rows-fr`}>
              {currentUser && (
                <ParticipantTile
                  participant={currentUser}
                  stream={localStream}
                  isSelf
                  isVideoCall={isVideoCall}
                  isMuted={isMuted}
                  isCameraOff={isCameraOff}
                  mirrorSelf={cameraFacing === 'user'}
                />
              )}

              {participants.map((p) => (
                <ParticipantTile
                  key={p.id}
                  participant={p}
                  stream={remoteStreams[p.id] || null}
                  isSelf={false}
                  isVideoCall={isVideoCall}
                  isMuted={false}
                  isCameraOff={false}
                />
              ))}
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="px-6 py-4 bg-black/55 border-t border-white/10 flex items-center justify-center gap-4 shrink-0">
          {status === 'incoming' ? (
            <>
              <button
                type="button"
                onClick={onDismissIncoming}
                className="px-6 py-3.5 rounded-full bg-[#D00000] hover:bg-[#9D0208] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg transition cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                Dismiss
              </button>

              <button
                type="button"
                onClick={onJoin}
                className="px-6 py-3.5 rounded-full bg-[#25d366] hover:bg-[#1ea952] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg transition cursor-pointer"
              >
                {isVideoCall ? <Video className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
                Join Group Call
              </button>
            </>
          ) : status === 'ended' ? (
            <button
              type="button"
              onClick={onDismissIncoming}
              className="btn-3d px-6 py-2.5 rounded-full text-white text-sm font-extrabold cursor-pointer"
            >
              Close
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-lg cursor-pointer ${
                  isMuted ? 'bg-[#D00000] text-white' : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideoCall && (
                <>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition shadow-lg cursor-pointer ${
                      isCameraOff
                        ? 'bg-[#D00000] text-white'
                        : 'bg-white/20 hover:bg-white/30 text-white'
                    }`}
                  >
                    {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>

                  <button
                    type="button"
                    onClick={onFlipCamera}
                    title="Flip camera (Front / Back)"
                    aria-label="Flip camera"
                    className="w-12 h-12 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition shadow-lg cursor-pointer"
                  >
                    <SwitchCamera className="w-5 h-5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onLeave}
                title="Leave group call"
                aria-label="Leave group call"
                className="px-5 h-12 rounded-full bg-[#D00000] hover:bg-[#9D0208] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(208,0,0,0.55)] transition cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                <span>Leave</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
