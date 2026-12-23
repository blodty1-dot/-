extends Control
## Стенд яйца с оружием: открытие по клавише E, точные шансы выпадения,
## оружие сохраняется в инвентарь (надеть — в Ангаре). Дубликат возвращает монеты.

var rolling := false
var roll_ticks := 0
var roll_timer: Timer
var coins_label: Label
var result_label: Label


func _ready() -> void:
    var content := GameData.build_page_background(self)

    var header := HBoxContainer.new()
    header.alignment = BoxContainer.ALIGNMENT_CENTER
    header.add_theme_constant_override("separation", 12)
    content.add_child(header)
    header.add_child(GameData.make_icon("res://assets/icons/star.png", 44))
    var title := GameData.make_label("СТЕНД ЯИЦ С ОРУЖИЕМ", 36)
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    header.add_child(title)

    ## Яйцо из примитива: скруглённая панель.
    var egg_panel := Panel.new()
    var egg_style := StyleBoxFlat.new()
    egg_style.bg_color = Color(0.95, 0.93, 0.85)
    egg_style.set_corner_radius_all(60)
    egg_panel.add_theme_stylebox_override("panel", egg_style)
    egg_panel.custom_minimum_size = Vector2(140, 180)
    egg_panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    content.add_child(egg_panel)

    coins_label = GameData.make_label("Монеты: %d" % int(GameData.profile["coins"]), 20, Color(1.0, 0.85, 0.3))
    coins_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(coins_label)

    var odds_text := "Шансы выпадения: Кулаки 5% | Дрель 30% | Клинок 40% | Молот 25%"
    var odds := GameData.make_label(odds_text, 18)
    odds.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(odds)

    var info := GameData.make_label(
        "Открытие стоит %d монет. За дубликат вернётся %d монет. Оружие попадёт в инвентарь — надеть его можно в Ангаре." % [
            GameData.EGG_COST, GameData.EGG_DUPLICATE_REFUND,
        ], 16, Color(0.75, 0.8, 0.9))
    info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(info)

    result_label = GameData.make_label("Нажми E или кнопку ниже", 24)
    result_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(result_label)

    var open_button := GameData.make_icon_button("Открыть яйцо (E) — %d монет" % GameData.EGG_COST, "res://assets/icons/star.png", 20)
    open_button.pressed.connect(_try_open)
    content.add_child(open_button)

    var back := GameData.make_icon_button("В лобби", "res://assets/icons/home.png", 18)
    back.pressed.connect(_back)
    content.add_child(back)

    roll_timer = Timer.new()
    roll_timer.wait_time = 0.06
    roll_timer.timeout.connect(_on_roll_tick)
    add_child(roll_timer)


func _process(_delta: float) -> void:
    if not rolling and Input.is_action_just_pressed("interact"):
        _try_open()


func _try_open() -> void:
    if rolling:
        return
    if int(GameData.profile["coins"]) < GameData.EGG_COST:
        result_label.text = "Не хватает монет: нужно %d" % GameData.EGG_COST
        return
    rolling = true
    roll_ticks = 0
    roll_timer.start()


func _on_roll_tick() -> void:
    roll_ticks += 1
    var weapons: Array = GameData.WEAPON_STATS.keys()
    result_label.text = String(weapons[randi() % weapons.size()]) + "..."
    if roll_ticks >= 30:
        roll_timer.stop()
        rolling = false
        _show_result()


func _show_result() -> void:
    var result: Dictionary = GameData.open_egg()
    if not bool(result.get("ok", false)):
        result_label.text = String(result.get("reason", "Ошибка"))
        return
    var weapon_name := String(GameData.WEAPON_STATS[String(result["weapon"])]["name"])
    if bool(result["duplicate"]):
        result_label.text = "Дубликат: %s! Возвращено %d монет" % [weapon_name, GameData.EGG_DUPLICATE_REFUND]
    else:
        result_label.text = "Выпало оружие: %s! Добавлено в инвентарь" % weapon_name
    coins_label.text = "Монеты: %d" % int(GameData.profile["coins"])


func _back() -> void:
    get_tree().change_scene_to_file("res://scenes/lobby.tscn")
