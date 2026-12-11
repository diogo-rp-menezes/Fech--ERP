using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;

namespace FechoERP.Installer
{
    public static class PayloadExtractor
    {
        // 32-byte trailer: 16-byte ASCII magic + 8-byte Int64 offset + 8-byte Int64 length
        private const string Magic = "FECHO_SFX_V1____";

        public static bool HasEmbeddedPayload(string exePath, out long offset, out long length)
        {
            offset = 0;
            length = 0;
            if (!File.Exists(exePath)) return false;

            using (var fs = new FileStream(exePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (fs.Length < 32) return false;
                fs.Seek(-32, SeekOrigin.End);
                var footer = new byte[32];
                int read = fs.Read(footer, 0, 32);
                if (read != 32) return false;

                string tag = Encoding.ASCII.GetString(footer, 0, 16);
                if (tag != Magic) return false;

                offset = BitConverter.ToInt64(footer, 16);
                length = BitConverter.ToInt64(footer, 24);
                return offset > 0 && length > 0 && (offset + length + 32) == fs.Length;
            }
        }

        public static void ExtractPrefix(
            string externalPayloadPath,
            string prefix,
            string targetDir,
            Action<string> log,
            Action<int> progressPercent)
        {
            Directory.CreateDirectory(targetDir);

            // Dev/testing mode: extract from external directory
            if (!string.IsNullOrEmpty(externalPayloadPath) && Directory.Exists(externalPayloadPath))
            {
                string sourceSub = Path.Combine(externalPayloadPath, prefix.TrimEnd('/'));
                if (!Directory.Exists(sourceSub))
                {
                    throw new DirectoryNotFoundException("Pasta de payload nao encontrada: " + sourceSub);
                }
                CopyDirectory(sourceSub, targetDir);
                if (progressPercent != null) progressPercent(100);
                return;
            }

            // External zip file
            if (!string.IsNullOrEmpty(externalPayloadPath) && File.Exists(externalPayloadPath))
            {
                using (var fs = new FileStream(externalPayloadPath, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    ExtractFromZipStream(fs, prefix, targetDir, log, progressPercent);
                }
                return;
            }

            // Embedded SFX trailer in current executable
            string exePath = Assembly.GetExecutingAssembly().Location;
            long offset;
            long length;
            if (!HasEmbeddedPayload(exePath, out offset, out length))
            {
                throw new InvalidOperationException(
                    "Este executavel nao contem o pacote embutido do Fecho ERP. " +
                    "Execute o build completo (node installer/scripts/build-installer.mjs) ou passe --payload.");
            }

            using (var fs = new FileStream(exePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var sub = new SubStream(fs, offset, length))
            {
                ExtractFromZipStream(sub, prefix, targetDir, log, progressPercent);
            }
        }

        private static void ExtractFromZipStream(
            Stream zipStream,
            string prefix,
            string targetDir,
            Action<string> log,
            Action<int> progressPercent)
        {
            string normalizedPrefix = prefix.Replace('\\', '/');
            if (!normalizedPrefix.EndsWith("/")) normalizedPrefix += "/";

            using (var archive = new ZipArchive(zipStream, ZipArchiveMode.Read, true))
            {
                int total = 0;
                foreach (var e in archive.Entries)
                {
                    string name = e.FullName.Replace('\\', '/');
                    if (name.StartsWith(normalizedPrefix, StringComparison.OrdinalIgnoreCase) && !name.EndsWith("/"))
                    {
                        total++;
                    }
                }

                int done = 0;
                foreach (var entry in archive.Entries)
                {
                    string name = entry.FullName.Replace('\\', '/');
                    if (!name.StartsWith(normalizedPrefix, StringComparison.OrdinalIgnoreCase)) continue;

                    string rel = name.Substring(normalizedPrefix.Length);
                    if (string.IsNullOrEmpty(rel)) continue;

                    string fullDest = Path.GetFullPath(Path.Combine(targetDir, rel.Replace('/', Path.DirectorySeparatorChar)));
                    string rootFull = Path.GetFullPath(targetDir);
                    if (!fullDest.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                    {
                        throw new InvalidOperationException("Caminho invalido no pacote: " + entry.FullName);
                    }

                    if (name.EndsWith("/"))
                    {
                        Directory.CreateDirectory(fullDest);
                        continue;
                    }

                    string dir = Path.GetDirectoryName(fullDest);
                    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

                    using (var inStream = entry.Open())
                    using (var outStream = new FileStream(fullDest, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        inStream.CopyTo(outStream);
                    }

                    done++;
                    if (progressPercent != null && total > 0 && (done % 25 == 0 || done == total))
                    {
                        progressPercent((int)((done * 100L) / total));
                    }
                }

                if (log != null) log("Extraidos " + done + " arquivos de '" + prefix + "'.");
            }
        }

        private static void CopyDirectory(string sourceDir, string destDir)
        {
            Directory.CreateDirectory(destDir);
            foreach (string file in Directory.GetFiles(sourceDir))
            {
                File.Copy(file, Path.Combine(destDir, Path.GetFileName(file)), true);
            }
            foreach (string dir in Directory.GetDirectories(sourceDir))
            {
                CopyDirectory(dir, Path.Combine(destDir, Path.GetFileName(dir)));
            }
        }

        private class SubStream : Stream
        {
            private readonly Stream _baseStream;
            private readonly long _offset;
            private readonly long _length;
            private long _position;

            public SubStream(Stream baseStream, long offset, long length)
            {
                _baseStream = baseStream;
                _offset = offset;
                _length = length;
                _position = 0;
                _baseStream.Seek(_offset, SeekOrigin.Begin);
            }

            public override bool CanRead { get { return true; } }
            public override bool CanSeek { get { return true; } }
            public override bool CanWrite { get { return false; } }
            public override long Length { get { return _length; } }

            public override long Position
            {
                get { return _position; }
                set { Seek(value, SeekOrigin.Begin); }
            }

            public override void Flush() { }

            public override int Read(byte[] buffer, int offset, int count)
            {
                long remaining = _length - _position;
                if (remaining <= 0) return 0;
                if (count > remaining) count = (int)remaining;
                _baseStream.Seek(_offset + _position, SeekOrigin.Begin);
                int read = _baseStream.Read(buffer, offset, count);
                _position += read;
                return read;
            }

            public override long Seek(long offset, SeekOrigin origin)
            {
                long target;
                if (origin == SeekOrigin.Begin) target = offset;
                else if (origin == SeekOrigin.Current) target = _position + offset;
                else target = _length + offset;

                if (target < 0 || target > _length) throw new ArgumentOutOfRangeException("offset");
                _position = target;
                return _position;
            }

            public override void SetLength(long value) { throw new NotSupportedException(); }
            public override void Write(byte[] buffer, int offset, int count) { throw new NotSupportedException(); }
        }
    }
}

