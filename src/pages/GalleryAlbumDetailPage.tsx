import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  Pencil,
  Upload,
} from 'lucide-react';
import {
  AlbumFormSheet,
  MultiPhotoUploadSheet,
  PhotoViewerModal,
} from '../components/GalleryFormSheets';
import { useAuth } from '../context/AuthContext';
import { useGallery } from '../context/GalleryContext';
import {
  AlbumLinkedType,
  AlbumVisibility,
  GalleryPhotoStatus,
  LINKED_ALBUM_TYPE_LABEL,
} from '../types/gallery';

export function GalleryAlbumDetailPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { albumId } = useParams<{ albumId: string }>();
  const { firebaseUser } = useAuth();
  const {
    albums,
    loading,
    isCommittee,
    isManager,
    getAlbumPhotos,
    fetchLinkedMatchPhoto,
  } = useGallery();

  const album = useMemo(
    () => albums.find((a) => a.id === albumId) || null,
    [albumId, albums],
  );

  const [linkedMatchUrl, setLinkedMatchUrl] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!album || album.linkedType !== AlbumLinkedType.MATCH || !album.linkedId) {
      setLinkedMatchUrl(null);
      return;
    }
    let active = true;
    fetchLinkedMatchPhoto(album.linkedId).then((url) => {
      if (active) setLinkedMatchUrl(url);
    });
    return () => {
      active = false;
    };
  }, [album, fetchLinkedMatchPhoto]);

  const photos = useMemo(
    () => (album ? getAlbumPhotos(album, linkedMatchUrl) : []),
    [album, getAlbumPhotos, linkedMatchUrl],
  );

  if (loading && !album) {
    return (
      <div className="list-card rounded-[22px] p-8 text-center">
        <div className="mx-auto h-8 w-8 rounded-full border-3 border-amber-200 border-t-amber-600 animate-spin" />
        <p className="mt-3 text-sm font-medium text-[#47635A]">অ্যালবাম লোড হচ্ছে…</p>
      </div>
    );
  }

  if (!album) {
    return (
      <div className="space-y-4">
        <Link
          to="/gallery?tab=gallery"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>গ্যালারিতে ফিরুন</span>
        </Link>
        <div className="list-card rounded-[22px] p-8 text-center">
          <p className="text-base font-bold text-[#10231C]">অ্যালবাম পাওয়া যায়নি</p>
          <p className="mt-1 text-xs text-[#47635A]">
            অ্যালবামটি হয়তো মুছে ফেলা হয়েছে বা দেখার অনুমতি নেই।
          </p>
        </div>
      </div>
    );
  }

  const canUpload = isCommittee || album.visibility === AlbumVisibility.ALL;
  const linkedRoute =
    album.linkedType === AlbumLinkedType.EVENT && album.linkedId
      ? `/events/${album.linkedId}`
      : album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId
        ? `/social/activities/${album.linkedId}`
        : album.linkedType === AlbumLinkedType.MATCH && album.linkedId
          ? `/sports/matches/${album.linkedId}`
          : album.linkedType === AlbumLinkedType.TOURNAMENT && album.linkedId
            ? `/sports/tournaments/${album.linkedId}`
            : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/gallery?tab=gallery"
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>গ্যালারি</span>
        </Link>
        <div className="flex items-center gap-2">
          {isManager && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="tap-scale flex h-11 w-11 items-center justify-center rounded-full border border-white bg-white/90 text-[#10231C]"
              aria-label="অ্যালবাম সম্পাদনা"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canUpload && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-700"
            >
              <Upload className="h-4 w-4" />
              <span>ছবি আপলোড</span>
            </button>
          )}
        </div>
      </div>

      {/* Header */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-amber-600 via-amber-500 to-yellow-500 p-5 text-white shadow-md shadow-amber-600/20">
        <div className="flex flex-wrap items-center gap-1.5">
          {album.visibility === AlbumVisibility.COMMITTEE && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold">
              <Lock className="h-3 w-3" />
              <span>শুধু কমিটি</span>
            </span>
          )}
          {album.linkedType !== AlbumLinkedType.NONE && (
            <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-bold">
              যুক্ত: {LINKED_ALBUM_TYPE_LABEL[album.linkedType]}
            </span>
          )}
          <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-bold tabular-nums">
            {photos.length}টি ছবি
          </span>
        </div>

        <h1 className="mt-2.5 break-words text-xl font-bold leading-snug sm:text-2xl">
          {album.name}
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-50 tabular-nums">
          <Calendar className="h-3.5 w-3.5" />
          <span>{album.date}</span>
        </p>
        {album.description && (
          <p className="mt-2 break-words text-sm text-amber-50/95">
            {album.description}
          </p>
        )}
        {linkedRoute && album.linkedTitle && (
          <Link
            to={linkedRoute}
            className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/20 px-3 text-xs font-bold text-white hover:bg-white/30"
          >
            <span className="truncate max-w-[240px]">{album.linkedTitle}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </Link>
        )}
      </section>

      {/* 3-Column Fast Thumbnail Grid */}
      {photos.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ImageIcon className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">
            এই অ্যালবামে এখনো কোনো ছবি নেই
          </p>
          <p className="mt-1 text-xs text-[#47635A]">
            {canUpload
              ? 'উপরের "ছবি আপলোড" বাটনে ট্যাপ করে ছবি যুক্ত করুন।'
              : 'কমিটি ছবি যুক্ত করলে এখানে দেখা যাবে।'}
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
          {photos.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setViewerIndex(idx)}
              className="tap-scale group relative aspect-square overflow-hidden rounded-2xl border border-white/70 bg-amber-50/60 shadow-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <img
                src={photo.thumbDataUrl}
                alt={photo.caption || album.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {photo.status === GalleryPhotoStatus.PENDING && (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-amber-500 px-2 py-0.5 text-[9.5px] font-bold text-black shadow-sm">
                  অপেক্ষমাণ
                </span>
              )}
              {photo.source !== 'gallery' && (
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[9.5px] font-bold text-white">
                  {photo.sourceLabel}
                </span>
              )}
            </button>
          ))}
        </section>
      )}

      {/* Sheets & Viewer */}
      <MultiPhotoUploadSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        album={album}
        onDone={(count) => {
          onToast(
            'success',
            isCommittee
              ? `${count}টি ছবি আপলোড হয়েছে।`
              : `${count}টি ছবি অনুমোদনের জন্য পাঠানো হয়েছে।`,
          );
        }}
      />

      {isManager && (
        <AlbumFormSheet
          open={editOpen}
          onClose={() => setEditOpen(false)}
          existing={album}
          onSaved={(_a, msg) => onToast('success', msg)}
        />
      )}

      {viewerIndex !== null && (
        <PhotoViewerModal
          photos={photos}
          initialIndex={viewerIndex}
          album={album}
          currentUid={firebaseUser?.uid || ''}
          onClose={() => setViewerIndex(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
