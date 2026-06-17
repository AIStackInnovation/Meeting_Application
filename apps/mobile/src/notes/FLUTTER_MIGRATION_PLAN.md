# AVI Meet — Flutter/Dart Migration Plan

This document outlines how to migrate the mobile app from React Native/Expo to Flutter/Dart while keeping the same backend and LiveKit infrastructure.

## What Stays the Same

| Component | Status |
|-----------|--------|
| Backend (Express + TypeScript) | ✅ No changes needed |
| LiveKit Server (Docker) | ✅ No changes needed |
| API Contract (REST endpoints) | ✅ No changes needed |
| LiveKit Room/Token Flow | ✅ Same concept, different SDK |

## API Contract (Keep These DTOs Simple)

The backend API uses simple JSON. Dart models should mirror these exactly:

```dart
// CreateMeetingRequest
{
  "title": "Daily Standup",
  "createdBy": "Avinash"
}

// CreateMeetingResponse
{
  "roomName": "daily-standup-abc123",
  "title": "Daily Standup",
  "inviteUrl": "http://localhost:5173/meeting/daily-standup-abc123"
}

// TokenRequest
{
  "roomName": "daily-standup-abc123",
  "participantName": "Avinash"
}

// TokenResponse
{
  "token": "eyJ...",
  "url": "ws://localhost:7880"
}
```

## Flutter Equivalent Packages

| React Native / JS | Flutter / Dart |
|---|---|
| `@livekit/components-react` | `livekit_client` |
| `livekit-client` | `livekit_client` |
| `react-native` | Flutter SDK |
| `fetch` / `axios` | `http` or `dio` |
| `expo-status-bar` | Built into Flutter |
| React Navigation | `go_router` or Navigator 2.0 |

## Recommended Flutter Project Structure

```
avi_meet_mobile/
  lib/
    main.dart                    # App entry point
    app.dart                     # MaterialApp + routing
    
    screens/
      home_screen.dart           # Create/Join meeting
      meeting_lobby_screen.dart  # Pre-join preview
      meeting_room_screen.dart   # LiveKit video room
    
    services/
      api_service.dart           # HTTP client for backend
      livekit_service.dart       # LiveKit connection wrapper
    
    models/
      meeting.dart               # Meeting, TokenResponse DTOs
      meeting.g.dart             # json_serializable generated
    
    widgets/
      app_button.dart            # Custom button
      app_input.dart             # Custom text field
      participant_tile.dart      # Video tile widget
      meeting_controls.dart      # Mic/Camera/Share bar
    
    config/
      constants.dart             # API URLs, app name
      theme.dart                 # Dark navy theme definition
    
    utils/
      error_handler.dart         # Error display helpers
  
  pubspec.yaml
  analysis_options.yaml
```

## Key Architecture Rules

1. **Keep business logic OUT of UI screens.**
   - Use services for API calls and LiveKit operations.
   - Screens should only handle UI state and call services.

2. **Use simple Dart models with `fromJson` / `toJson`.**
   - Use `json_serializable` or manual factory constructors.
   - Keep models matching the exact API contract above.

3. **LiveKit integration in Flutter:**
   ```dart
   // pubspec.yaml
   dependencies:
     livekit_client: ^2.3.0
   
   // Connect to room
   final room = Room();
   await room.connect(url, token);
   
   // Publish local tracks
   await room.localParticipant?.setCameraEnabled(true);
   await room.localParticipant?.setMicrophoneEnabled(true);
   ```

4. **State management:** Start with `ChangeNotifier` + `Provider` for simplicity. Migrate to Riverpod or BLoC later if needed.

5. **Theme:** Use Flutter `ThemeData` with the same color palette:
   ```dart
   ThemeData(
     brightness: Brightness.dark,
     scaffoldBackgroundColor: Color(0xFF0C0A20),
     primaryColor: Color(0xFF22D3EE),
     // ... match Tailwind navy/cyan palette
   )
   ```

## Migration Steps

1. Create new Flutter project: `flutter create avi_meet_mobile`
2. Set up project structure as above
3. Create Dart models matching API contract
4. Create `ApiService` class with `http` or `dio`
5. Build screens one-by-one:
   - HomeScreen → home_screen.dart
   - MeetingLobbyScreen → meeting_lobby_screen.dart
   - MeetingRoomScreen → meeting_room_screen.dart
6. Integrate `livekit_client` for video
7. Apply dark theme matching web design
8. Test against the SAME backend server

## Testing Checklist

- [ ] API calls work against existing Express backend
- [ ] LiveKit token generation works
- [ ] Video/audio connection to self-hosted LiveKit works
- [ ] Controls (mute, camera, share, leave) work
- [ ] UI matches web design language (dark navy + cyan)
