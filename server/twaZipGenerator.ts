import { ZipArchive, ZipOptions } from 'archiver';
import path from 'path';
import fs from 'fs';
import { Request, Response } from 'express';

function createZipArchive(options: ZipOptions = { zlib: { level: 9 } }) {
  return new ZipArchive(options);
}

export function handleDownloadTwaProjectZip(req: Request, res: Response) {
  try {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host') || 'diabaai.ai.studio';
    const appHost = Array.isArray(host) ? host[0] : host;
    const fullUrl = `${protocol}://${appHost}`;

    const rawVersionCode = parseInt(req.query.versionCode as string, 10);
    const versionCode = !isNaN(rawVersionCode) && rawVersionCode > 0 ? rawVersionCode : 2;
    const versionName = (req.query.versionName as string) || '1.0.1';

    // Read assetlinks if available (defaulting to the fixed RuStor certificate fingerprint)
    let fingerprint = 'FE:32:3D:BE:FD:C4:0D:DA:7B:20:08:69:20:64:55:C4:9F:95:B5:79:B6:4C:5C:FA:9D:B3:22:E4:E6:03:C8:B0';
    let allFingerprints: string[] = [fingerprint];
    const assetlinksPath = path.join(process.cwd(), 'public', '.well-known', 'assetlinks.json');
    if (fs.existsSync(assetlinksPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(assetlinksPath, 'utf-8'));
        if (Array.isArray(raw) && Array.isArray(raw[0]?.target?.sha256_cert_fingerprints) && raw[0].target.sha256_cert_fingerprints.length > 0) {
          allFingerprints = raw[0].target.sha256_cert_fingerprints;
          fingerprint = allFingerprints[0];
        }
      } catch (e) {
        // use fallback
      }
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="DiabaAI-Android-GooglePlay-TWA.zip"');

    const archive = createZipArchive({
      zlib: { level: 9 }
    });

    archive.on('error', (err) => {
      console.error('Error generating TWA ZIP archive:', err);
      if (!res.headersSent) {
        res.status(500).send('Archive creation failed');
      }
    });

    archive.pipe(res);

    // 1. Root build.gradle
    archive.append(`buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.2'
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

task clean(type: Delete) {
    delete rootProject.buildDir
}
`, { name: 'build.gradle' });

    // 2. settings.gradle
    archive.append(`include ':app'
rootProject.name = "DiabaAI"
`, { name: 'settings.gradle' });

    // 3. gradle.properties
    archive.append(`org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
`, { name: 'gradle.properties' });

    // 4. gradle/wrapper/gradle-wrapper.properties
    archive.append(`distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.2-bin.zip
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`, { name: 'gradle/wrapper/gradle-wrapper.properties' });

    // 5. app/build.gradle
    archive.append(`apply plugin: 'com.android.application'

android {
    namespace 'ai.diaba.app'
    compileSdkVersion 34

    defaultConfig {
        applicationId "ai.diaba.app"
        minSdkVersion 21
        targetSdkVersion 34
        versionCode ${versionCode}
        versionName "${versionName}"

        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"

        manifestPlaceholders = [
            hostName: "${appHost}",
            defaultUrl: "${fullUrl}/",
            launcherName: "DiabaAI",
            assetStatements: '[{ \\"relation\\": [\\"delegate_permission/common.handle_all_urls\\"], \\"target\\": {\\"namespace\\": \\"android_app\\", \\"package_name\\": \\"ai.diaba.app\\", \\"sha256_cert_fingerprints\\": [\\"${fingerprint}\\"]}}]',
            applicationId: "ai.diaba.app"
        ]
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_1_8
        targetCompatibility JavaVersion.VERSION_1_8
    }
}

dependencies {
    implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.5.0'
    implementation 'androidx.appcompat:appcompat:1.6.1'
}
`, { name: 'app/build.gradle' });

    // 6. app/src/main/AndroidManifest.xml
    archive.append(`<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="ai.diaba.app">

    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="\${launcherName}"
        android:roundIcon="@mipmap/ic_launcher"
        android:supportsRtl="true"
        android:theme="@style/Theme.DiabaAI">

        <meta-data
            android:name="asset_statements"
            android:value="\${assetStatements}" />

        <activity
            android:name="com.google.androidbrowserhelper.trusted.LauncherActivity"
            android:exported="true"
            android:label="\${launcherName}"
            android:theme="@style/Theme.DiabaAI">

            <meta-data
                android:name="android.support.customtabs.trusted.DEFAULT_URL"
                android:value="\${defaultUrl}" />

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="\${hostName}" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`, { name: 'app/src/main/AndroidManifest.xml' });

    // 7. app/src/main/res/values/styles.xml
    archive.append(`<resources>
    <style name="Theme.DiabaAI" parent="Theme.AppCompat.NoActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
        <item name="android:windowBackground">@color/colorPrimary</item>
        <item name="android:navigationBarColor">@color/colorPrimary</item>
    </style>
</resources>
`, { name: 'app/src/main/res/values/styles.xml' });

    // 8. app/src/main/res/values/colors.xml
    archive.append(`<resources>
    <color name="colorPrimary">#ffffff</color>
    <color name="colorPrimaryDark">#ffffff</color>
    <color name="colorAccent">#14b8a6</color>
</resources>
`, { name: 'app/src/main/res/values/colors.xml' });

    // 9. app/src/main/res/values/strings.xml
    archive.append(`<resources>
    <string name="app_name">DiabaAI</string>
</resources>
`, { name: 'app/src/main/res/values/strings.xml' });

    // 10. twa-manifest.json (Bubblewrap CLI format)
    archive.append(JSON.stringify({
      packageId: "ai.diaba.app",
      host: appHost,
      name: "DiabaAI - ИИ Дневник Диабета",
      launcherName: "DiabaAI",
      themeColor: "#ffffff",
      navigationColor: "#ffffff",
      backgroundColor: "#ffffff",
      enableNotifications: true,
      startUrl: "/",
      iconUrl: `${fullUrl}/pwa-512x512.png`,
      maskableIconUrl: `${fullUrl}/pwa-maskable-512x512.png`,
      appVersionName: versionName,
      appVersionCode: versionCode,
      shortcuts: [
        {
          name: "Калькулятор ХЕ",
          shortName: "ХЕ калькулятор",
          url: "/?tab=food",
          chosenIconUrl: `${fullUrl}/icons/icon-96.png`
        },
        {
          name: "Замер сахара",
          shortName: "Глюкоза",
          url: "/?tab=glucose",
          chosenIconUrl: `${fullUrl}/icons/icon-96.png`
        }
      ],
      generatorApp: "bubblewrap-cli",
      webManifestUrl: `${fullUrl}/manifest.json`,
      fallbackType: "customtabs",
      fingerprints: allFingerprints.map((fp) => ({
        name: "RuStor Signing Key",
        value: fp
      })),
      features: {
        locationDelegation: { enabled: false },
        playBilling: { enabled: false }
      },
      alphaDependencies: {
        enabled: false
      },
      enableSiteSettingsShortcut: true,
      isChromeOSOnly: false,
      isMetaQuest: false
    }, null, 2), { name: 'twa-manifest.json' });

    // 11. Copy Icons to mipmap
    const iconMappings = [
      { src: 'public/icons/icon-48.png', dest: 'app/src/main/res/mipmap-mdpi/ic_launcher.png' },
      { src: 'public/icons/icon-72.png', dest: 'app/src/main/res/mipmap-hdpi/ic_launcher.png' },
      { src: 'public/icons/icon-96.png', dest: 'app/src/main/res/mipmap-xhdpi/ic_launcher.png' },
      { src: 'public/icons/icon-144.png', dest: 'app/src/main/res/mipmap-xxhdpi/ic_launcher.png' },
      { src: 'public/icons/icon-192.png', dest: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png' },
      { src: 'public/pwa-512x512.png', dest: 'store_assets/play_store_icon_512x512.png' },
      { src: 'public/icon.svg', dest: 'store_assets/icon.svg' },
      { src: 'public/.well-known/assetlinks.json', dest: 'assetlinks.json' },
      { src: 'public/privacy.html', dest: 'privacy-policy.html' }
    ];

    for (const mapping of iconMappings) {
      const fullPath = path.join(process.cwd(), mapping.src);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: mapping.dest });
      }
    }

    // 12. README with full instructions
    archive.append(`# DiabaAI — Исходный Android TWA проект для Google Play Store & RuStor

Этот проект представляет собой официальный пакет Android Trusted Web Activity (TWA) для приложения **DiabaAI**.
Он настроен для сборки установочного файла **Android App Bundle (.aab)** для Google Play и **APK** для RuStor.

---

## 🚀 Вариант 1: Сборка в 1 клик онлайн через PWABuilder (Без установки Android Studio)

Самый быстрый и удобный способ получить готовый подписанный **.aab** (для Google Play) и **.apk** (для RuStor / тестирования):

1. Перейдите на официальный сервис Microsoft & Google:
   👉 **https://www.pwabuilder.com**
2. Введите URL вашего приложения:
   \`${fullUrl}\`
3. Нажмите **«Package for stores»** → выберите **«Android»**
4. Нажмите **«Generate»** / **«Download Package»**
5. Вы мгновенно скачаете архив, содержащий:
   - \`app-release.aab\` — готовый установочный бандл для Google Play Console!
   - \`app-release.apk\` — готовый установочный APK-файл для RuStor и ручной установки!
   - Ключ подписи \`signing.keystore\` и отпечаток SHA-256 для \`assetlinks.json\`.

---

## 🛠 Вариант 2: Сборка в Android Studio

1. Откройте **Android Studio**
2. Выберите **File → Open** и укажите эту распакованную папку.
3. Дождитесь завершения Gradle Sync.
4. В верхнем меню выберите **Build → Generate Signed Bundle / APK...**
5. Выберите **Android App Bundle (.aab)** для Google Play или **APK** для RuStor.
6. Укажите ваш существующий Keystore или создайте новый через встроенный мастер (запомните пароль и alias).
7. Выберите Release и нажмите **Create**.
8. Готовый файл появится в папке \`app/release/app-release.aab\`.

---

## 💻 Вариант 3: Сборка через консоль (Gradle CLI)

\`\`\`bash
# Сборка Release Android App Bundle (.aab) для Google Play
./gradlew bundleRelease

# Сборка Release APK (.apk) для RuStor / тестирования
./gradlew assembleRelease
\`\`\`

---

## 📦 Вариант 4: Bubblewrap CLI (Google)

В корне этой папки уже лежит готовый \`twa-manifest.json\`:

\`\`\`bash
npm install -g @bubblewrap/cli
bubblewrap build
\`\`\`

---

## 📋 Инструкция по загрузке в Google Play Console

1. Зайдите в аккаунт разработчика: **https://play.google.com/console**
2. Нажмите **«Создать приложение»**:
   - Название: **DiabaAI - ИИ Дневник Диабетика**
   - Язык по умолчанию: **Русский**
   - Тип: **Приложение** (Бесплатное)
3. Перейдите в раздел **Выпуск → Рабочая версия** (или **Тестирование → Внутреннее тестирование**).
4. Нажмите **«Создать новый выпуск»** и загрузите ваш файл \`app-release.aab\`.
5. В разделе **«Конфиденциальность приложений»** укажите ссылку на политику конфиденциальности:
   \`${fullUrl}/privacy.html\`
6. В разделе **«Информация для Google Play»**:
   - Загрузите иконку 512×512 из папки \`store_assets/play_store_icon_512x512.png\`
   - Заполните краткое и полное описание
7. Сохраните и отправьте на проверку в Google Play!

---

## 🔐 Настройка Digital Asset Links (убирает рамки браузера)

Для того чтобы приложение открывалось как нативное без адресной строки Chrome:
1. В Google Play Console перейдите в раздел **Настройки → Подписание приложений**.
2. Скопируйте **Отпечаток сертификата SHA-256** (SHA-256 fingerprint).
3. В приложении DiabaAI перейдите в **Настройки → RuStor & Google Play → AssetLinks** и вставьте этот SHA-256.
4. Файл автоматически опубликуется по адресу:
   \`${fullUrl}/.well-known/assetlinks.json\`

---
Готово! Ваше приложение полностью соответствует стандартам Google Play Console (Target SDK 34, 64-bit, AAB, TWA).
`, { name: 'README.md' });

    // 13. GitHub Actions CI/CD workflow for automated Cloud APK & AAB build
    archive.append(`name: Build Android APK & AAB

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
    - uses: actions/checkout@v4

    - name: Set up JDK 17
      uses: actions/setup-java@v4
      with:
        java-version: '17'
        distribution: 'temurin'
        cache: gradle

    - name: Grant execute permission for gradlew
      run: chmod +x gradlew || true

    - name: Build with Gradle
      run: |
        if [ -f "./gradlew" ]; then
          ./gradlew assembleRelease bundleRelease || ./gradlew assembleDebug
        else
          gradle assembleRelease || gradle assembleDebug
        fi

    - name: Upload APK Artifact
      uses: actions/upload-artifact@v4
      with:
        name: DiabaAI-Android-APK
        path: app/build/outputs/apk/**/*.apk

    - name: Upload AAB Bundle (Google Play)
      uses: actions/upload-artifact@v4
      with:
        name: DiabaAI-GooglePlay-AAB
        path: app/build/outputs/bundle/**/*.aab
`, { name: '.github/workflows/android-build.yml' });

    // 14. Keystore generation script (Linux / macOS)
    archive.append(`#!/bin/bash
echo "=== Генерация Android Keystore для подписи DiabaAI ==="
keytool -genkey -v -keystore upload-keystore.jks -alias diabaai -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=DiabaAI, OU=DiabaAI, O=DiabaAI, L=Moscow, ST=Moscow, C=RU"
echo ""
echo "=== Ваш отпечаток сертификата SHA-256 (вставьте его в assetlinks.json): ==="
keytool -list -v -keystore upload-keystore.jks -alias diabaai | grep "SHA256:" || keytool -list -v -keystore upload-keystore.jks -alias diabaai | grep "SHA-256:"
echo "========================================================================"
`, { name: 'generate-keystore.sh', mode: 0o755 });

    // 15. Keystore generation script (Windows CMD/BAT)
    archive.append(`@echo off
chcp 65001 > nul
echo ========================================================
echo   Генерация Android Keystore для подписи DiabaAI
echo ========================================================
where keytool >nul 2>nul
if %errorlevel% neq 0 (
    echo [ВНИМАНИЕ] Утилита keytool не найдена в системном PATH.
    echo Она входит в состав Java JDK или Android Studio.
    echo Вы можете открыть этот проект в Android Studio:
    echo   Меню Build - Generate Signed Bundle / APK
    echo.
    pause
    exit /b 1
)
keytool -genkey -v -keystore upload-keystore.jks -alias diabaai -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=DiabaAI, OU=DiabaAI, O=DiabaAI, L=Moscow, ST=Moscow, C=RU"
echo.
echo === Ваш отпечаток сертификата SHA-256 (вставьте его в assetlinks.json): ===
keytool -list -v -keystore upload-keystore.jks -alias diabaai
pause
`, { name: 'generate-keystore.bat' });

    // 16. Build APK script (Linux / macOS)
    archive.append(`#!/bin/bash
echo "=== Сборка Release APK и AAB для DiabaAI ==="
if command -v gradle &> /dev/null; then
    gradle assembleRelease bundleRelease || gradle assembleDebug
elif [ -f "./gradlew" ]; then
    chmod +x ./gradlew
    ./gradlew assembleRelease bundleRelease || ./gradlew assembleDebug
else
    echo "Установите Gradle или откройте проект в Android Studio (File -> Open)"
fi
echo "Сборка завершена! Проверьте папку app/build/outputs/apk/ и app/build/outputs/bundle/"
`, { name: 'build-apk.sh', mode: 0o755 });

    // 17. Build APK script (Windows)
    archive.append(`@echo off
chcp 65001 > nul
echo ========================================================
echo   Сборка Release APK и AAB для DiabaAI
echo ========================================================
echo.

where gradle >nul 2>nul
if %errorlevel% equ 0 (
    echo [1/2] Запуск сборки через Gradle...
    call gradle assembleRelease bundleRelease
    if %errorlevel% equ 0 (
        echo.
        echo [УСПЕХ] APK и AAB успешно собраны!
        echo Файлы находятся в папках:
        echo   - app\\build\\outputs\\apk\\release\\
        echo   - app\\build\\outputs\\bundle\\release\\
    ) else (
        echo [ОШИБКА] Сборка не удалась.
    )
) else (
    echo [ИНФОРМАЦИЯ] Gradle не установлен в переменной PATH.
    echo.
    echo Самый простой способ собрать APK на компьютере:
    echo 1. Установите бесплатный Android Studio: https://developer.android.com/studio
    echo 2. Запустите Android Studio и выберите «Open» (Открыть эту папку проекта)
    echo 3. В верхнем меню выберите: Build - Build Bundle(s) / APK(s) - Build APK(s)
    echo.
    echo Готовый APK появится через 1 минуту в папке app\\build\\outputs\\apk\\
)

echo.
echo ========================================================
pause
`, { name: 'build-apk.bat' });

    // 18. Unix gradlew wrapper starter
    archive.append(`#!/bin/sh
APP_BASE_NAME=\`basename "$0"\`
DIRNAME=\`dirname "$0"\`
if [ -z "$DIRNAME" ]; then
  DIRNAME="."
fi
exec gradle "$@"
`, { name: 'gradlew', mode: 0o755 });

    // 19. Windows gradlew.bat
    archive.append(`@rem Gradle startup script for Windows
@if "%DEBUG%"=="" @echo off
gradle %*
`, { name: 'gradlew.bat' });

    archive.finalize();
  } catch (err: any) {
    console.error('Failed to generate TWA project ZIP:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
