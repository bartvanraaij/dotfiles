export BASH_SILENCE_DEPRECATION_WARNING=1
export PS1='$ '

[ -f "$HOME/.bashrc" ] && source "$HOME/.bashrc"

. "$HOME/.config/laravel-cli/env.sh"
