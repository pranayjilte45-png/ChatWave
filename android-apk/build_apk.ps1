$ErrorActionPreference = 'Stop'

$proj = "C:\Users\LENOVO\.gemini\antigravity\scratch\chatwave\android-apk"
$jbrBin = "C:\Program Files\Android\Android Studio\jbr\bin"
$bt = "C:\Users\LENOVO\AppData\Local\Android\Sdk\build-tools\36.0.0"
$androidJar = "C:\Users\LENOVO\AppData\Local\Android\Sdk\platforms\android-35\android.jar"
$keystore = "$proj\chatwave-app.jks"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"

$build = "$proj\build"
if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$build\gen", "$build\classes", "$build\dex" | Out-Null

# 1. Generate release keystore if missing
if (-not (Test-Path $keystore)) {
    & "$jbrBin\keytool.exe" -genkeypair -v -keystore $keystore -alias chatwave `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass ChatWave2026 -keypass ChatWave2026 `
        -dname "CN=Pranay Jilte, OU=ChatWave, O=ChatWave, L=India, C=IN"
    if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
}

# 2. Compile resources with aapt2
& "$bt\aapt2.exe" compile --dir "$proj\res" -o "$build\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

# 3. Link manifest & resources (minSdk 21, targetSdk 34, Android 35 platform)
& "$bt\aapt2.exe" link -o "$build\base.apk" `
    --manifest "$proj\AndroidManifest.xml" `
    -I $androidJar `
    --java "$build\gen" `
    --min-sdk-version 21 `
    --target-sdk-version 34 `
    --version-code 3 `
    --version-name "1.2" `
    --auto-add-overlay `
    "$build\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

# 4. Compile Java (target Java 8 bytecode for universal Android compatibility)
& "$jbrBin\javac.exe" --release 8 -cp $androidJar -d "$build\classes" `
    "$build\gen\com\pranay\chatwave\R.java" `
    "$proj\src\com\pranay\chatwave\MainActivity.java"
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

# 5. Convert class files to DEX using d8
$classFiles = Get-ChildItem "$build\classes" -Recurse -Filter "*.class" | ForEach-Object { $_.FullName }
& "$bt\d8.bat" --release --min-api 21 --lib $androidJar --output "$build\dex" @classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

# 6. Merge classes.dex into base.apk while preserving STORED entries (resources.arsc)
$mergeCode = @'
import java.io.*;
import java.util.zip.*;
public class MergeApk {
    public static void main(String[] args) throws Exception {
        String baseApk = args[0], dexFile = args[1], outApk = args[2];
        try (ZipInputStream zin = new ZipInputStream(new FileInputStream(baseApk));
             ZipOutputStream zout = new ZipOutputStream(new FileOutputStream(outApk))) {
            byte[] buf = new byte[8192];
            ZipEntry entry;
            while ((entry = zin.getNextEntry()) != null) {
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                int r;
                while ((r = zin.read(buf)) != -1) baos.write(buf, 0, r);
                byte[] data = baos.toByteArray();
                ZipEntry outEntry = new ZipEntry(entry.getName());
                if (entry.getMethod() == ZipEntry.STORED) {
                    outEntry.setMethod(ZipEntry.STORED);
                    outEntry.setSize(data.length);
                    outEntry.setCompressedSize(data.length);
                    CRC32 crc = new CRC32();
                    crc.update(data);
                    outEntry.setCrc(crc.getValue());
                } else {
                    outEntry.setMethod(ZipEntry.DEFLATED);
                }
                zout.putNextEntry(outEntry);
                zout.write(data);
                zout.closeEntry();
            }
            byte[] dexBytes = java.nio.file.Files.readAllBytes(new File(dexFile).toPath());
            ZipEntry dexEntry = new ZipEntry("classes.dex");
            dexEntry.setMethod(ZipEntry.DEFLATED);
            zout.putNextEntry(dexEntry);
            zout.write(dexBytes);
            zout.closeEntry();
        }
    }
}
'@
Set-Content -Path "$build\MergeApk.java" -Value $mergeCode -Encoding ASCII
& "$jbrBin\javac.exe" "$build\MergeApk.java"
& "$jbrBin\java.exe" -cp $build MergeApk "$build\base.apk" "$build\dex\classes.dex" "$build\unaligned.apk"
if ($LASTEXITCODE -ne 0) { throw "MergeApk failed" }

# 7. Zipalign (4-byte alignment required for resources.arsc on Android 11+)
& "$bt\zipalign.exe" -f -p 4 "$build\unaligned.apk" "$build\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

# 8. Sign with apksigner (v1 + v2 + v3)
$finalApk = "$proj\ChatWave-App.apk"
& "$bt\apksigner.bat" sign `
    --ks $keystore `
    --ks-key-alias chatwave `
    --ks-pass pass:ChatWave2026 `
    --key-pass pass:ChatWave2026 `
    --v1-signing-enabled true `
    --v2-signing-enabled true `
    --v3-signing-enabled true `
    --min-sdk-version 21 `
    --out $finalApk `
    "$build\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "apksigner sign failed" }

Write-Output "=== VERIFY ==="
cmd /c "`"$bt\apksigner.bat`" verify -v --min-sdk-version 21 `"$finalApk`" 2>nul"
Write-Output "VERIFY_EXIT=$LASTEXITCODE"
Write-Output "=== ZIPALIGN CHECK ==="
& "$bt\zipalign.exe" -c 4 $finalApk
Write-Output "ZIPALIGN_EXIT=$LASTEXITCODE"
Write-Output "=== BADGING ==="
& "$bt\aapt2.exe" dump badging $finalApk | Select-Object -First 12
Get-Item $finalApk | Select-Object FullName, Length
