/*
  Copyright 2025 缎金SatinAu

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

window.initPlaylistPage = function() {
  if (typeof initPageComments === 'function') {
    initPageComments('playlist-comments', 'playlist');
  }
  const container = document.getElementById('bilibili-list');
  if (!container) return;

  const playlistFetch = typeof fetchCdn === 'function' ? fetchCdn : fetch;
  const jsonUrl = typeof fetchCdn === 'function' ? '/data/playlist.json' : `${getCdnBaseUrl()}/data/playlist.json`;

  playlistFetch(jsonUrl)
    .then(response => {
      if (!response.ok) throw new Error('Network response was not ok');
      return response.json();
    })
    .then(data => {
      if (!container.isConnected) return;
      container.replaceChildren();

      if (!data || data.length === 0) {
        container.innerHTML = '<p style="grid-column: 1/-1; text-align:center;">暂无视频</p>';
        return;
      }

      data.forEach(item => {
        const wrapper = document.createElement('div');
        wrapper.className = 'video-wrapper';

        const mask = document.createElement('div');
        mask.className = 'video-mask';
        mask.innerHTML = `
          <svg class="play-icon" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
          <div class="video-title">${item.title || '哔哩哔哩视频'}</div>
        `;

        mask.addEventListener('click', function() {
          wrapper.replaceChildren();

          const iframe = document.createElement('iframe');
          iframe.src = `//player.bilibili.com/player.html?isOutside=true&aid=${item.aid}&bvid=${item.bvid}&cid=${item.cid}&p=1&autoplay=1&high_quality=1`;
          iframe.scrolling = 'no';
          iframe.border = '0';
          iframe.frameBorder = '0';
          iframe.setAttribute('framespacing', '0');
          iframe.allowFullscreen = true;
          iframe.sandbox = 'allow-top-navigation allow-same-origin allow-forms allow-scripts';
          iframe.title = item.title || 'Bilibili Video';

          wrapper.appendChild(iframe);
        });

        wrapper.appendChild(mask);
        container.appendChild(wrapper);
      });
    })
    .catch(error => {
      console.error('Fetch playlist error:', error);
      if (container.isConnected) {
        container.innerHTML = '<p style="grid-column: 1/-1; text-align:center; color: var(--word-color);">加载歌单失败</p>';
      }
    });
};

document.addEventListener('DOMContentLoaded', window.initPlaylistPage);
